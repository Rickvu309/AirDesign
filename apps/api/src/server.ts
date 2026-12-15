import { fontLane } from "./font-lane.js"
import { fontRouteList } from "./platform/font-route.js"
import { servedFontMetrics } from "./platform/font-metrics.js"
import { FontSource } from "./platform/font-source.js"
import { randomUUID } from "node:crypto"
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import { limits } from "@airdesign/doom"

import {
  oauthRoutes,
  mcpRoutes,
  viewTools,
  readBearer,
  readRevokeRequest,
  readAccountCookie,
  readSessionCookie,
  readTokenRequest,
  type FormPairs,
} from "@airdesign/catalog"
import { accountMade, accountPeople, findAccess, openSmokeSession } from "./account/account.js"
import { filterForwardedHeaders } from "./platform/forward-secret.js"
import { type AgentKey, agentKey, airaName } from "./oauth/agent-key.js"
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
import { sourceOf } from "./account/sign-in-source.js"
import { drawingBudget, newcomer } from "./platform/svg-draw.js"
import { ClientDocuments } from "./oauth/cimd.js"
import { oauthConsentRoutes } from "./oauth-consent-routes.js"
import { agentHost } from "./doom/agent-host.js"
import { DeckCache } from "./doom/deck-cache.js"
import { DeckScreenshots } from "./doom/deck-screenshots.js"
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
import { countedFinder } from "./logo-lookups.js"
import { sendJson, sendAnswer, answerSize, notFound, answerNoRoute } from "./http-response.js"
import { answeredAtMcpDoor } from "./mcp-door.js"
import { bodyOnce } from "./request-body.js"
import { jsonTyped, keepSessionFor, ownPage, sentJson, type RouteCaller } from "./own-page.js"
import { bearerPrincipal, revokeToken, tokenAnswer } from "./oauth/tokens.js"
import { refusalOf, type ReportCrash, type Track } from "./signals/signals.js"
import type { Work } from "./signals/thread-watch.js"
import { exportRoute } from "./deck-export-route.js"
import { filesRoute } from "./files-route.js"
import { requireLocalLink } from "./sign-in-link.js"
import { signInRouteList } from "./sign-in-routes.js"
import { waitlistRouteList } from "./waitlist/waitlist-routes.js"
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
  readonly decks: DeckCache
  readonly track: Track
  readonly countClient: CountClient
  readonly crash: ReportCrash
  readonly trimHistory: boolean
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
  readonly work: Work
  readonly query: URLSearchParams
  readonly body: () => Promise<Buffer | undefined>
}

type Serve = (visit: Visit) => Promise<void>

export type Route = {
  readonly method: "GET" | "POST" | "any"
  readonly caller: RouteCaller
  readonly path: string
  readonly serve: Serve
  readonly cap?: number
}

export const smokeEmail = "smoke@airdesign.app"
const localBase = "http://127.0.0.1"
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
  if (!(await ownPage(visit))) return undefined
  const email = await signedIn(visit)
  if (email === undefined) return undefined
  if (!(await jsonTyped(visit))) return undefined
  const json = await jsonBody(visit)
  return json === undefined ? undefined : { email, raw: json.raw }
}

function jsonRoute<Read extends Reader>(
  served: { readonly path: string; readonly read: Read },
  answer: (visit: Visit, parsed: Accepted<Read>, email: string) => Promise<unknown>,
): PostRoute<Visit> {
  return {
    method: "POST",
    caller: "own-page",
    path: served.path,
    serve: async (visit) => {
      const signed = await signedJson(visit)
      if (signed === undefined) return
      const parsed = served.read(signed.raw) as ReturnType<Read>
      const answered = accepted(parsed) ? await answer(visit, parsed, signed.email) : parsed
      if (answered !== undefined) await sendAnswer(visit.res, answered)
    },
  }
}

async function deckLimit({ options, now }: Visit, email: string): Promise<string | undefined> {
  const admission = await admitCaller(options.session, email, "deck", now())
  return admission.ok ? undefined : admission.text
}

type Caller = {
  readonly email: string
  readonly agentKey: AgentKey
  readonly agentName: string
  readonly client: string
  readonly source: "aira" | "mcp"
  readonly connected?: number | undefined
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
      connected: bearer.connected,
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

async function registerRoute(visit: Visit): Promise<void> {
  const parsed = await readJson(visit, readRegistration)
  if (parsed === undefined) return
  if (!parsed.ok) {
    sendJson(visit.res, 400, { error: parsed.refusal })
    return
  }
  const answer = await registerClient(visit.options.session, parsed, sourceOf(visit.req, visit.options.forwardSecret))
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
  if (await answeredAtMcpDoor(visit)) return
  const called = await caller(visit)
  if (called === undefined) return
  const body = await visit.body()
  if (body === undefined) {
    answerSize(res)
    return
  }
  const at = now()
  const session: Parameters<typeof serveMcp>[1] = {
    agent: called.agentKey,
    name: called.agentName,
    mint: () => `${called.agentKey}-${mint()}`,
  }
  await serveMcp(
    {
      ...agentHost({
        deck: options.deck,
        email: called.email,
        agent: called.agentKey,
        people: (emails) => accountPeople(options.session, emails),
        tell: mailTeller(options.send, options.publicOrigin, options.inviteMails),
        mint,
        origin: options.publicOrigin,
        redact: templateRedactor({
          db: options.session,
          now,
          fonts: options.fonts,
          aira: options.aira,
          mint,
          draw: options.draw,
          cpu: options.cpu,
        }),
        fonts: options.fonts,
        ...(options.originals === undefined ? {} : { originals: options.originals }),
        ...(options.imageNet === undefined ? {} : { imageNet: options.imageNet }),
        logos: countedFinder(visit, called.email),
        photos: options.photos,
        accountLimits: options.accountLimits,
        screenshots: options.screenshots,
        decks: options.decks,
        screenshotWait: options.screenshotWait,
        deckCreated: () =>
          options.track(called.email, { event: "deck_created", properties: { source: called.source } }),
        reach: { aira: called.source === "aira", connected: called.connected, said: () => session.said },
      }),
      sendFeedback: (text, once) => options.reports.save(called.email, { text }, "agent", once),
      ...(options.truth === undefined ? {} : { truth: options.truth }),
      admit: (kind) => admitCaller(options.session, called.email, kind, at, called.agentKey),
    },
    session,
    {
      hosts: options.hosts ?? localHosts,
      origins: originsOf(options),
      bodyCap: limits.body,
      toolCalled: (tool) => {
        visit.work.named(tool)
        return (ok, code) => {
          if (Object.values(viewTools).some((name) => name === tool)) return
          options.track(called.email, {
            event: "mcp_tool_called",
            properties: { tool, ok, client: called.client, refusal: refusalOf(ok, code) },
          })
        }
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

const http = { ownPage, signedIn, signedJson, jsonRoute, answerSize, sendJson, clearSessionCookie, gone, notFound }

export const routes: readonly Route[] = [
  ...fontRouteList(({ options, req }: Visit) => fontLane(options.session, req, options.forwardSecret)),
  { method: "GET", caller: "anyone", path: mcpRoutes.resourceMetadata.path, serve: resourceMetadataRoute },
  { method: "GET", caller: "anyone", path: mcpRoutes.resourceMetadataByPath.path, serve: resourceMetadataRoute },
  { method: "GET", caller: "anyone", path: mcpRoutes.authorizationMetadata.path, serve: authorizationMetadataRoute },
  ...healthRoutes,
  { method: "POST", caller: "link-or-token", path: "/smoke/session", serve: smokeRoute },
  { method: "any", caller: "agent", path: mcpRoutes.mcp.path, serve: mcpRoute },
  { method: "any", caller: "anyone", path: mcpRoutes.serverCard.path, serve: serverCardRoute },
  imageUploadRoute(sendJson),
  ...airaRouteList(http),
  airaUsageRoute(http),
  feedbackHttp(http),
  ...creditsRouteList(http),
  { method: "POST", caller: "oauth-client", path: oauthRoutes.register.path, serve: registerRoute },
  ...oauthConsentRoutes(http),
  { method: "POST", caller: "oauth-client", path: oauthRoutes.token.path, serve: tokenRoute, cap: limits.form },
  { method: "POST", caller: "oauth-client", path: oauthRoutes.revoke.path, serve: revokeRoute, cap: limits.form },
  ...signInRouteList(jsonBody),
  ...waitlistRouteList({ ownPage, jsonBody, sentJson, sendJson }),
  exportRoute(http),
  filesRoute,
  crashReportRoute(http),
  intercomTokenHttp(http),
  ...doomRouteList(http),
  logoRoute(http, countedFinder),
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
        cpu: visit.options.cpu,
      }),
  }),
  ...presentRouteList({ ...http, people: (visit: Visit) => (emails) => accountPeople(visit.options.session, emails) }),
  ...accountRouteList(http),
]

const unwatched: Work = { named: () => undefined, done: () => undefined }

function handle(context: Context): void {
  const { req, res } = context
  let name = "request"
  const serve = async (): Promise<void> => {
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
    filterForwardedHeaders(req.headers, context.options.forwardSecret)
    keepSessionFor(route.caller, req.headers)
    name = `${route.method} ${route.path}`
    const work = context.options.watch?.begin(name) ?? unwatched
    try {
      await route.serve({ ...context, name, work, query: url.searchParams, body })
    } finally {
      work.done()
    }
  }
  serve().catch((error: unknown) => {
    answerThrow(context, name, error)
  })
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
    decks: new DeckCache(),
    track,
    countClient: clientCounter(track, given.now ?? Date.now),
    crash: given.crash ?? (() => undefined),
    trimHistory: given.trimHistory ?? false,
  }
  if (given.recordFontComparison !== undefined) servedFontMetrics(options.fonts, given.recordFontComparison)
  requireOrigin("publicOrigin", options.publicOrigin)
  requireOrigin("siteOrigin", options.siteOrigin)
  requireLocalLink(options)
  requireDomain(options.cookieDomain)
  checkedResource(options.resource)
  const now = options.now ?? Date.now
  const mint = options.mint ?? randomUUID
  drawingBudget.judge(async (lane) => newcomer(await accountMade(options.session, lane), now()), now)
  void options.listen.open().catch(() => undefined)
  const server = createServer((req, res) => {
    handle({ options, now, mint, req, res })
  })
  startBackgroundJobs(server, {
    session: options.session,
    now,
    track,
    sweepAira: given.aira !== undefined,
    forwardFeedback: given.forwardFeedback ? () => options.reports.retry() : undefined,
  })
  return server
}
