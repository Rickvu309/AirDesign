import { fontRouteList } from "./platform/font-route.js"
import { servedFontMetrics } from "./platform/font-metrics.js"
import { FontSource } from "./platform/font-source.js"
import { randomUUID } from "node:crypto"
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import { limits } from "@airdesign/doom"

import {
  signInRoutes,
  oauthRoutes,
  mcpRoutes,
  viewTools,
  readBearer,
  readCode,
  readEmail,
  readHost,
  readLinkToken,
  readRevokeRequest,
  readAccountCookie,
  readSessionCookie,
  readTokenRequest,
  type FormPairs,
} from "@airdesign/catalog"
import { acceptCode, acceptLink, accountPeople, findAccess, issueMail, openSmokeSession } from "./account/account.js"
import { agentKey, airaName } from "./oauth/agent-key.js"
import { FeedbackReports, feedbackHttp } from "./account/feedback.js"
import { accountRouteList } from "./account/account-route.js"
import { intercomTokenHttp } from "./account/intercom-token.js"
import { admitCaller } from "./account/caller-log.js"
import { accountCookie, clearSessionCookie, keptSeconds, signedInCookies } from "./account/session-cookie.js"
import { Closing } from "./aira/aira-closing.js"
import { airaRouteList } from "./aira/aira-route.js"
import { creditsRouteList } from "./usage/credits-route.js"
import { airaUsageRoute } from "./aira/aira-usage-route.js"
import { readRegistration, registerClient } from "./oauth/clients.js"
import { ClientDocuments } from "./oauth/cimd.js"
import { oauthConsentRoutes } from "./oauth-consent-routes.js"
import { agentHost } from "./doom/agent-host.js"
import { DeckCache } from "./doom/deck-cache.js"
import { DeckScreenshots } from "./doom/deck-screenshots.js"
import { ServerPictures } from "./picture/server-pictures.js"
import { DeckFollowers } from "./doom/deck-followers.js"
import type { Accepted, PostRoute, SignedJson } from "./platform/json-route.js"
import { serveMcp, serveServerCard } from "./mcp/mcp.js"
import { sameSecret } from "./platform/secrets.js"
import { checkedResource, readUrl } from "./platform/resource.js"
import { requireDomain, requireOrigin } from "./platform/start-origins.js"
import { authorizationMetadata, resourceChallenge, resourceMetadata } from "./oauth/discovery.js"
import { doomRouteList, doomViewHost } from "./doom/doom-route.js"
import { shareRouteList } from "./doom/share-route.js"
import { presentRouteList } from "./doom/present-route.js"
import { clientCounter, type CountClient } from "./doom/older-clients.js"
import { imageUploadRoute } from "./doom/image-upload.js"
import { healthRoutes } from "./health-route.js"
import { templateRedactor } from "./aira/template-redaction.js"
import { mailTeller } from "./doom/share-mail.js"
import { logoRoute } from "./doom/logo-route.js"
import { logoFinder } from "./doom/brand-logo.js"
import { sendJson, redirect, answerSize, notFound, answerNoRoute } from "./http-response.js"
import { bodyOnce } from "./request-body.js"
import { bearerPrincipal, revokeToken, tokenAnswer } from "./oauth/tokens.js"
import { refusalOf, type ReportCrash, type Track } from "./signals/signals.js"
import { exportRoute } from "./deck-export-route.js"
import { crashReportRoute } from "./crash-route.js"
import { answerThrow, rememberSignedIn } from "./throw-answer.js"
import { startBackgroundJobs } from "./background-jobs.js"
import type { ApiOptions } from "./api-options.js"

type ServedOptions = ApiOptions & {
  readonly reports: FeedbackReports
  readonly clients: ClientDocuments
  readonly fonts: FontSource
  readonly closing: Closing
  readonly followers: DeckFollowers
  readonly screenshots: DeckScreenshots
  readonly pictures: ServerPictures
  readonly decks: DeckCache
  readonly track: Track
  readonly countClient: CountClient
  readonly crash: ReportCrash
}

type Context = {
  readonly options: ServedOptions
  readonly now: () => number
  readonly mint: () => string
  readonly req: IncomingMessage
  readonly res: ServerResponse
}

type Visit = Context & {
  readonly name: string
  readonly query: URLSearchParams
  readonly body: () => Promise<Buffer | undefined>
}

type Serve = (visit: Visit) => Promise<void>

export type Route = {
  readonly method: "GET" | "POST" | "any"
  readonly path: string
  readonly serve: Serve
  readonly cap?: number
}

export const smokeEmail = "smoke@airdesign.app"
const localBase = "http://127.0.0.1"
const unservedMethod = "This address does not answer that method."
const unreadHost = "The request host could not be read."
const mcpMethods = ["GET", "HEAD", "POST", "DELETE"]
const localHosts = ["localhost", "127.0.0.1", "[::1]"]

function parsedJson(body: Buffer): unknown {
  if (body.length === 0) return undefined
  try {
    return JSON.parse(body.toString("utf8")) as unknown
  } catch {
    return undefined
  }
}

type Reader = (raw: unknown) => { readonly ok: boolean }

function accepted<Value extends { readonly ok: boolean }>(
  value: Value,
): value is Extract<Value, { readonly ok: true }> {
  return value.ok
}

async function jsonBody(visit: Visit): Promise<{ readonly raw: unknown } | undefined> {
  const body = await visit.body()
  if (body === undefined) {
    answerSize(visit.res)
    return undefined
  }
  return { raw: parsedJson(body) }
}

async function readJson<Read extends Reader>(visit: Visit, read: Read): Promise<ReturnType<Read> | undefined> {
  const json = await jsonBody(visit)
  return json === undefined ? undefined : (read(json.raw) as ReturnType<Read>)
}

async function readForm<Parsed>(
  visit: Visit,
  read: (contentType: unknown, pairs: FormPairs) => Parsed,
): Promise<Parsed | undefined> {
  const body = await visit.body()
  if (body === undefined) {
    answerSize(visit.res)
    return undefined
  }
  return read(visit.req.headers["content-type"], new URLSearchParams(body.toString("utf8")))
}

function readTarget(raw: string | undefined): URL | undefined {
  if (raw === undefined || !raw.startsWith("/")) return undefined
  const target = readUrl(raw, localBase)
  return target?.origin === localBase ? target : undefined
}

function gone(res: ServerResponse): AbortSignal {
  const controller = new AbortController()
  res.on("close", () => {
    if (!res.writableEnded) controller.abort()
  })
  return controller.signal
}

async function signedIn({ options, req, res, body }: Visit): Promise<string | undefined> {
  const token = readSessionCookie(req.headers.cookie)
  const access = token === undefined ? undefined : await findAccess(options.session, token)
  if (access !== undefined) {
    if (readAccountCookie(req.headers.cookie) !== access.device)
      res.setHeader("set-cookie", accountCookie(access.device, keptSeconds, options.cookieDomain))
    rememberSignedIn(req, access.email)
    return access.email
  }
  await body()
  sendJson(res, 401, { ok: false, refusal: "session" }, accountCookie("", 0, options.cookieDomain))
  return undefined
}

async function signedJson(visit: Visit): Promise<SignedJson | undefined> {
  const email = await signedIn(visit)
  if (email === undefined) return undefined
  const json = await jsonBody(visit)
  return json === undefined ? undefined : { email, raw: json.raw }
}

function jsonRoute<Read extends Reader>(
  served: { readonly path: string; readonly read: Read },
  answer: (visit: Visit, parsed: Accepted<Read>, email: string) => Promise<unknown>,
): PostRoute<Visit> {
  return {
    method: "POST",
    path: served.path,
    serve: async (visit) => {
      const signed = await signedJson(visit)
      if (signed === undefined) return
      const parsed = served.read(signed.raw) as ReturnType<Read>
      const answered = accepted(parsed) ? await answer(visit, parsed, signed.email) : parsed
      if (answered !== undefined) sendJson(visit.res, 200, answered)
    },
  }
}

async function deckLimit({ options, now }: Visit, email: string): Promise<string | undefined> {
  const admission = await admitCaller(options.session, email, "deck", now())
  return admission.ok ? undefined : admission.text
}

type Caller = {
  readonly email: string
  readonly agentKey: string
  readonly agentName: string
  readonly client: string
  readonly source: "aira" | "mcp"
}

async function caller(visit: Visit): Promise<Caller | undefined> {
  const { options, now, req, res } = visit
  const authorization = req.headers.authorization
  if (authorization === undefined) {
    res.setHeader("www-authenticate", resourceChallenge(options))
    const email = await signedIn(visit)
    return email === undefined
      ? undefined
      : {
          email,
          agentKey: agentKey("aira", email),
          agentName: airaName,
          client: airaName,
          source: "aira",
        }
  }
  const secret = readBearer(authorization)
  const bearer = secret === undefined ? undefined : await bearerPrincipal(options.session, secret, now())
  if (bearer?.ok === true) {
    rememberSignedIn(req, bearer.principal)
    return {
      email: bearer.principal,
      agentKey: agentKey("grant", bearer.grant),
      agentName: bearer.agentName,
      client: bearer.client,
      source: "mcp",
    }
  }
  await visit.body()
  res.setHeader("www-authenticate", resourceChallenge(options, "invalid_token"))
  sendJson(res, 401, { error: "invalid_token" })
  return undefined
}

async function smokeRoute({ options, req, res, body }: Visit): Promise<void> {
  await body()
  const given = readBearer(req.headers.authorization)
  if (options.smokeToken === undefined || given === undefined || !sameSecret(given, options.smokeToken)) {
    notFound(res)
    return
  }
  const session = await openSmokeSession(options.session, smokeEmail)
  sendJson(res, 200, { ok: true }, await signedInCookies(options.session, options.cookieDomain, session))
}

async function emailRoute(visit: Visit): Promise<void> {
  const parsed = await readJson(visit, readEmail)
  if (parsed === undefined) return
  if (!parsed.ok) {
    sendJson(visit.res, 400, parsed)
    return
  }
  await issueMail(visit.options.session, parsed.email, visit.options.publicOrigin, visit.options.send)
  sendJson(visit.res, 202, { ok: true })
}

async function codeRoute(visit: Visit): Promise<void> {
  const { options, res } = visit
  const parsed = await readJson(visit, readCode)
  if (parsed === undefined) return
  if (!parsed.ok) {
    sendJson(res, 400, parsed)
    return
  }
  const session = await acceptCode(options.session, parsed.email, parsed.code)
  if (session === undefined) {
    sendJson(res, 401, { ok: false, refusal: "code" })
    return
  }
  if (session.created) options.track(session.email, { event: "signed_up", properties: {} })
  sendJson(res, 200, { ok: true }, await signedInCookies(options.session, options.cookieDomain, session.token))
}

async function linkRoute({ options, query, res }: Visit): Promise<void> {
  const token = readLinkToken(query.get("token"))
  const expired = `${options.siteOrigin}/sign-in/expired`
  if (token === undefined) {
    redirect(res, expired)
    return
  }
  const session = await acceptLink(options.session, token)
  if (session === undefined) {
    redirect(res, expired)
    return
  }
  if (session.created) options.track(session.email, { event: "signed_up", properties: {} })
  redirect(res, "/", await signedInCookies(options.session, options.cookieDomain, session.token))
}

async function registerRoute(visit: Visit): Promise<void> {
  const parsed = await readJson(visit, readRegistration)
  if (parsed === undefined) return
  if (!parsed.ok) {
    sendJson(visit.res, 400, { error: parsed.refusal })
    return
  }
  const answer = await registerClient(visit.options.session, parsed)
  sendJson(visit.res, answer.status, answer.body)
}

async function tokenRoute(visit: Visit): Promise<void> {
  const { options, now, res } = visit
  res.setHeader("cache-control", "no-store")
  const parsed = await readForm(visit, (type, pairs) => readTokenRequest(type, pairs, visit.req.headers.authorization))
  if (parsed === undefined) return
  if (!parsed.ok) {
    sendJson(res, 400, { error: parsed.refusal })
    return
  }
  const answer = await tokenAnswer({ db: options.session, own: options.resource, now: now() }, parsed)
  sendJson(res, answer.status, answer.body)
}

async function revokeRoute(visit: Visit): Promise<void> {
  const { options, res } = visit
  res.setHeader("cache-control", "no-store")
  const parsed = await readForm(visit, readRevokeRequest)
  if (parsed === undefined) return
  const answer = await revokeToken(options.session, parsed.ok ? parsed.token : undefined)
  sendJson(res, answer.status, answer.body)
}

const originsOf = (options: ApiOptions) => ({ app: options.publicOrigin, site: options.siteOrigin })

async function mcpRoute(visit: Visit): Promise<void> {
  const { options, now, mint, req, res, name } = visit
  if (!mcpMethods.includes(req.method ?? "")) {
    await visit.body()
    res.setHeader("allow", mcpMethods.join(", "))
    sendJson(res, 405, { ok: false, refusal: unservedMethod })
    return
  }
  if (readHost(req.headers.host) === undefined) {
    await visit.body()
    sendJson(res, 400, { ok: false, refusal: unreadHost })
    return
  }
  const called = await caller(visit)
  if (called === undefined) return
  const body = await visit.body()
  if (body === undefined) {
    answerSize(res)
    return
  }
  const at = now()
  await serveMcp(
    {
      ...agentHost({
        deck: options.deck,
        email: called.email,
        people: (emails) => accountPeople(options.session, emails),
        tell: mailTeller(options.send, options.publicOrigin),
        mint,
        origin: options.publicOrigin,
        redact: templateRedactor({
          db: options.session,
          now,
          fonts: options.fonts,
          aira: options.aira,
          mint,
          draw: options.draw,
        }),
        fonts: options.fonts,
        ...(options.originals === undefined ? {} : { originals: options.originals }),
        ...(options.imageNet === undefined ? {} : { imageNet: options.imageNet }),
        logos: logoFinder(options),
        screenshots: options.screenshots,
        pictures: options.pictures,
        decks: options.decks,
        screenshotWait: options.screenshotWait,
        deckCreated: () =>
          options.track(called.email, { event: "deck_created", properties: { source: called.source } }),
      }),
      sendFeedback: (text, once) => options.reports.save(called.email, { text }, "agent", once),
      admit: (kind) => admitCaller(options.session, called.email, kind, at, called.agentKey),
    },
    {
      agent: called.agentKey,
      name: called.agentName,
      mint: () => `${called.agentKey}-${mint()}`,
    },
    {
      hosts: options.hosts ?? localHosts,
      origins: originsOf(options),
      bodyCap: limits.body,
      toolCalled: (tool, ok, code) => {
        if (Object.values(viewTools).some((name) => name === tool)) return
        options.track(called.email, {
          event: "mcp_tool_called",
          properties: { tool, ok, client: called.client, refusal: refusalOf(ok, code) },
        })
      },
      instrument: (server) => options.instrumentMcp?.(server, called.email, called.client),
      fail: (error) => answerThrow(visit, name, error),
    },
    req,
    res,
    body,
    doomViewHost(options, called.email, options.viewHold),
  )
}

async function serverCardRoute({ options, req, res, body }: Visit): Promise<void> {
  await body()
  serveServerCard(req, res, options.resource, originsOf(options))
}

async function resourceMetadataRoute({ options, res }: Visit): Promise<void> {
  sendJson(res, 200, resourceMetadata(options))
}

async function authorizationMetadataRoute({ options, res }: Visit): Promise<void> {
  sendJson(res, 200, authorizationMetadata(options))
}

const http = { signedIn, signedJson, jsonRoute, answerSize, sendJson, clearSessionCookie, gone, notFound }

export const routes: readonly Route[] = [
  ...fontRouteList,
  { method: "GET", path: mcpRoutes.resourceMetadata.path, serve: resourceMetadataRoute },
  { method: "GET", path: mcpRoutes.resourceMetadataByPath.path, serve: resourceMetadataRoute },
  { method: "GET", path: mcpRoutes.authorizationMetadata.path, serve: authorizationMetadataRoute },
  ...healthRoutes,
  { method: "POST", path: "/smoke/session", serve: smokeRoute },
  { method: "any", path: mcpRoutes.mcp.path, serve: mcpRoute },
  { method: "any", path: mcpRoutes.serverCard.path, serve: serverCardRoute },
  imageUploadRoute(sendJson),
  ...airaRouteList(http),
  airaUsageRoute(http),
  feedbackHttp(http),
  ...creditsRouteList(http),
  { method: "POST", path: oauthRoutes.register.path, serve: registerRoute },
  ...oauthConsentRoutes(http),
  { method: "POST", path: oauthRoutes.token.path, serve: tokenRoute, cap: limits.form },
  { method: "POST", path: oauthRoutes.revoke.path, serve: revokeRoute, cap: limits.form },
  { method: "POST", path: signInRoutes.email.path, serve: emailRoute },
  { method: "POST", path: signInRoutes.code.path, serve: codeRoute },
  { method: "GET", path: signInRoutes.link.path, serve: linkRoute },
  exportRoute(http),
  crashReportRoute(http),
  intercomTokenHttp(http),
  ...doomRouteList(http),
  logoRoute(http, (visit: Visit) => logoFinder(visit.options)),
  ...shareRouteList({
    ...http,
    deckLimit,
    people: (visit: Visit) => (emails) => accountPeople(visit.options.session, emails),
    redact: (visit: Visit) =>
      templateRedactor({
        db: visit.options.session,
        now: visit.now,
        fonts: visit.options.fonts,
        aira: visit.options.aira,
        mint: visit.mint,
        draw: visit.options.draw,
      }),
  }),
  ...presentRouteList({ ...http, people: (visit: Visit) => (emails) => accountPeople(visit.options.session, emails) }),
  ...accountRouteList(http),
]

async function handle(context: Context): Promise<void> {
  const { req, res } = context
  let name = "request"
  try {
    const url = readTarget(req.url)
    const route = routes.find(
      (candidate) =>
        candidate.path === url?.pathname && (candidate.method === "any" || candidate.method === req.method),
    )
    const body = bodyOnce(req, route?.cap ?? limits.body)
    if (url === undefined || route === undefined) {
      await body()
      answerNoRoute(res, url)
      return
    }
    name = `${route.method} ${route.path}`
    await route.serve({ ...context, name, query: url.searchParams, body })
  } catch (error) {
    answerThrow(context, name, error)
  }
}

export function createApi(given: ApiOptions): Server {
  const track = given.track ?? (() => undefined)
  const options: ServedOptions = {
    ...given,
    reports: new FeedbackReports({
      db: given.session,
      commit: given.commit ?? "unknown",
      now: given.now ?? Date.now,
      track,
      ...(given.forwardFeedback && { send: given.forwardFeedback }),
    }),
    clients: new ClientDocuments(given.clientNet),
    fonts: given.fonts ?? new FontSource(given.originals),
    closing: given.closing ?? new Closing({ db: given.session, listen: given.listen }),
    followers: new DeckFollowers(given.now ?? Date.now),
    screenshots: new DeckScreenshots(),
    pictures: given.pictures ?? new ServerPictures(),
    decks: new DeckCache(),
    track,
    countClient: clientCounter(track, given.now ?? Date.now),
    crash: given.crash ?? (() => undefined),
  }
  if (given.recordFontComparison !== undefined) servedFontMetrics(options.fonts, given.recordFontComparison)
  requireOrigin("publicOrigin", options.publicOrigin)
  requireOrigin("siteOrigin", options.siteOrigin)
  requireDomain(options.cookieDomain)
  checkedResource(options.resource)
  const now = options.now ?? Date.now
  const mint = options.mint ?? randomUUID
  void options.listen.open().catch(() => undefined)
  const server = createServer((req, res) => {
    void handle({ options, now, mint, req, res })
  })
  server.on("close", () => void options.pictures.close())
  startBackgroundJobs(server, {
    session: options.session,
    now,
    track,
    sweepAira: given.aira !== undefined,
    forwardFeedback: given.forwardFeedback ? () => options.reports.retry() : undefined,
  })
  return server
}
