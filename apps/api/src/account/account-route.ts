import type { IncomingMessage, ServerResponse } from "node:http"

import {
  accountRoutes,
  creatorRoutes,
  readAccountName,
  readEmail,
  readGrantId,
  readNoFields,
  readSessionCookie,
  readSlideFormat,
  signOutRoutes,
} from "@airdesign/catalog"

import { deleteAccess } from "./account.js"
import { screenFor } from "../oauth/clients.js"
import { advance, connectedGrants, readApproval } from "../oauth/grants.js"
import { accountFormat, pickFormat } from "../doom/doom-deck.js"
import { creatorTemplates, renameAuthor } from "../doom/templates.js"
import { drainOriginals } from "../doom/original.js"
import type { OriginalStore } from "../platform/original-store.js"
import { isUniqueViolation, type Sql } from "../platform/pool.js"
import { readUrl } from "../platform/resource.js"

export type AccountVisit = {
  readonly options: {
    readonly session: Sql
    readonly deck: Sql
    readonly originals?: OriginalStore
    readonly cookieDomain?: string
    readonly resource: string
  }
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly body: () => Promise<Buffer | undefined>
}

export type AccountHttp<Visit extends AccountVisit> = {
  readonly signedIn: (visit: Visit) => Promise<string | undefined>
  readonly answerSize: (res: ServerResponse) => void
  readonly parsedJson: (body: Buffer) => unknown
  readonly sendJson: (res: ServerResponse, status: number, body: unknown, cookie?: string | readonly string[]) => void
  readonly clearSessionCookie: (cookieDomain?: string) => readonly string[]
}

type AccountRoute<Visit> = {
  readonly method: "POST"
  readonly path: string
  readonly serve: (visit: Visit) => Promise<void>
}

function jsonBody(req: IncomingMessage): boolean {
  return req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() === "application/json"
}

async function deleteAccount<Visit extends AccountVisit>(http: AccountHttp<Visit>, visit: Visit): Promise<void> {
  const { options, req, res } = visit
  const email = await http.signedIn(visit)
  if (email === undefined) return
  const body = await visit.body()
  if (body === undefined) {
    http.answerSize(res)
    return
  }
  const confirmed = readEmail(http.parsedJson(body))
  if (!jsonBody(req) || !confirmed.ok || confirmed.email !== email) {
    http.sendJson(res, 400, { ok: false, refusal: "field" })
    return
  }
  await options.session.query("select session.delete_account($1)", [email])
  await drainOriginals(options.deck, options.originals, { owner: email })
  http.sendJson(res, 200, { ok: true }, http.clearSessionCookie(options.cookieDomain))
}

export async function sessionBody<Visit extends AccountVisit>(
  http: AccountHttp<Visit>,
  visit: Visit,
): Promise<{ readonly email: string; readonly body: Buffer } | undefined> {
  const { req, res } = visit
  if (req.headers.authorization !== undefined) {
    if ((await visit.body()) === undefined) {
      http.answerSize(res)
      return undefined
    }
    http.sendJson(res, 401, { ok: false, refusal: "session" })
    return undefined
  }
  const email = await http.signedIn(visit)
  if (email === undefined) return undefined
  const body = await visit.body()
  if (body === undefined) {
    http.answerSize(res)
    return undefined
  }
  return { email, body }
}

async function profile<Visit extends AccountVisit>(
  http: AccountHttp<Visit>,
  visit: Visit,
  save: boolean,
): Promise<void> {
  const session = await sessionBody(http, visit)
  if (session === undefined) return
  const raw = http.parsedJson(session.body)
  const parsed = save ? readAccountName(raw) : readNoFields(raw)
  if (!jsonBody(visit.req) || !parsed.ok) {
    http.sendJson(visit.res, 400, { ok: false, refusal: "field" })
    return
  }
  const result =
    "name" in parsed
      ? await rename(visit.options.session, session.email, parsed.name)
      : await visit.options.session.query<Profile>(
          "select email, name, handle, bio from session.account where email = $1",
          [session.email],
        )
  const named = result.rows[0]
  if ("name" in parsed && named !== undefined)
    await renameAuthor(visit.options.deck, session.email, { name: named.name ?? "", handle: named.handle })
  const format = await accountFormat(visit.options.deck, session.email)
  http.sendJson(visit.res, 200, { ok: true, account: { ...result.rows[0], format } })
}

type Profile = { email: string; name: string | null; handle: string; bio: string | null }

const placeholderHandle = "^creator-[0-9a-f]{6}(-[0-9]+)?$"

const renameSql = `
with wanted as (select session.free_handle($2) as handle)
update session.account account set name = $2,
  handle = case when account.handle ~ '${placeholderHandle}' and wanted.handle !~ '^creator-'
    then wanted.handle else account.handle end
from wanted
where account.email = $1
returning account.email, account.name, account.handle, account.bio`

const renameAttempts = 8

async function rename(db: Sql, email: string, name: string) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.query<Profile>(renameSql, [email, name])
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === renameAttempts) throw error
    }
  }
}

async function creatorProfile<Visit extends AccountVisit>(http: AccountHttp<Visit>, visit: Visit): Promise<void> {
  const session = await sessionBody(http, visit)
  if (session === undefined) return
  const parsed = creatorRoutes.profile.read(http.parsedJson(session.body))
  if (!parsed.ok) {
    http.sendJson(visit.res, 200, parsed)
    return
  }
  const found = await visit.options.session.query<Profile>(
    "select email, name, handle, bio from session.account where handle = $1",
    [parsed.handle],
  )
  const creator = found.rows[0]
  if (creator === undefined) {
    http.sendJson(visit.res, 200, { ok: false, refusal: "missing" })
    return
  }
  const listed = await creatorTemplates(visit.options.deck, creator.email, session.email)
  http.sendJson(visit.res, 200, {
    ok: true,
    creator: {
      name: creator.name ?? "",
      handle: creator.handle,
      bio: creator.bio,
      templates: listed.templates.length,
      uses: listed.uses,
    },
    templates: listed.templates,
  })
}

async function format<Visit extends AccountVisit>(http: AccountHttp<Visit>, visit: Visit): Promise<void> {
  const session = await sessionBody(http, visit)
  if (session === undefined) return
  const parsed = readSlideFormat(http.parsedJson(session.body))
  if (!jsonBody(visit.req) || !parsed.ok) {
    http.sendJson(visit.res, 400, { ok: false, refusal: "field" })
    return
  }
  await pickFormat(visit.options.deck, session.email, parsed.format)
  http.sendJson(visit.res, 200, { ok: true, format: parsed.format })
}

async function listAgents<Visit extends AccountVisit>(http: AccountHttp<Visit>, visit: Visit): Promise<void> {
  const { options, req, res } = visit
  const session = await sessionBody(http, visit)
  if (session === undefined) return
  if (!jsonBody(req) || !readNoFields(http.parsedJson(session.body)).ok) {
    http.sendJson(res, 400, { ok: false, refusal: "field" })
    return
  }
  const grants = await connectedGrants(options.session, session.email)
  http.sendJson(res, 200, {
    ok: true,
    account: { email: session.email },
    mcp: options.resource,
    agents: grants.map((row) => ({
      id: row.id,
      name: row.name,
      agent: screenFor({ name: row.name, redirectUris: row.redirect_uris }, row.redirect_uri),
      host: readUrl(row.redirect_uri)?.host ?? "",
      connected: row.connected.toISOString(),
    })),
  })
}

async function revokeAgent<Visit extends AccountVisit>(http: AccountHttp<Visit>, visit: Visit): Promise<void> {
  const { options, req, res } = visit
  const session = await sessionBody(http, visit)
  if (session === undefined) return
  const parsed = readGrantId(http.parsedJson(session.body))
  if (!jsonBody(req) || !parsed.ok) {
    http.sendJson(res, 400, { ok: false, refusal: "field" })
    return
  }
  const stored = await readApproval(options.session, parsed.id)
  if (stored === undefined || stored.grant.principal !== session.email) {
    http.sendJson(res, 403, { ok: false, refusal: "owner" })
    return
  }
  if (stored.grant.revoked) {
    http.sendJson(res, 200, { ok: true })
    return
  }
  const advanced = await advance(options.session, parsed.id, { command: "revoke" }, { issue: false })
  if (advanced?.lost === true) {
    http.sendJson(res, 503, { ok: false, refusal: "server" })
    return
  }
  http.sendJson(res, 200, { ok: true })
}

async function signOut<Visit extends AccountVisit>(http: AccountHttp<Visit>, visit: Visit): Promise<void> {
  const { options, req, res } = visit
  if ((await visit.body()) === undefined) {
    http.answerSize(res)
    return
  }
  const token = readSessionCookie(req.headers.cookie)
  if (token !== undefined) await deleteAccess(options.session, token)
  http.sendJson(res, 200, { ok: true }, http.clearSessionCookie(options.cookieDomain))
}

export function accountRouteList<Visit extends AccountVisit>(http: AccountHttp<Visit>): readonly AccountRoute<Visit>[] {
  return [
    { method: "POST", path: accountRoutes.profile.path, serve: (visit) => profile(http, visit, false) },
    { method: "POST", path: accountRoutes.name.path, serve: (visit) => profile(http, visit, true) },
    { method: "POST", path: accountRoutes.format.path, serve: (visit) => format(http, visit) },
    { method: "POST", path: accountRoutes.delete.path, serve: (visit) => deleteAccount(http, visit) },
    { method: "POST", path: accountRoutes.agents.path, serve: (visit) => listAgents(http, visit) },
    { method: "POST", path: accountRoutes.revokeAgent.path, serve: (visit) => revokeAgent(http, visit) },
    { method: "POST", path: creatorRoutes.profile.path, serve: (visit) => creatorProfile(http, visit) },
    { method: "POST", path: signOutRoutes.session.path, serve: (visit) => signOut(http, visit) },
  ]
}
