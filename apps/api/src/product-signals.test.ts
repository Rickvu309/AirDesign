import { createHmac } from "node:crypto"
import { once } from "node:events"
import { gunzipSync } from "node:zlib"
import { limits } from "@airdesign/doom"
import { allowance } from "@airdesign/usage"
import {
  airaRoutes,
  countryHeader,
  creditsRoutes,
  productVersion,
  deckExportRoute,
  doomRoutes,
  mcpRoutes,
  oauthRoutes,
  signInRoutes,
  viewTools,
} from "@airdesign/catalog"
import { CLIENT_CAPABILITIES_META_KEY, PROTOCOL_VERSION_META_KEY } from "@modelcontextprotocol/server"
import { Client } from "pg"
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"
import { staleTurn } from "./aira/aira.js"
import { DeckListen, openPool, type Mail, type Sql } from "./index.js"
import { createSignals } from "./signals/signals.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, askForm, cookieFrom, postgresInfo, serve, signInByCode, verifierPair } from "./testing/harness.js"

const secret = "test-user-secret-not-real-0123456789abcdef"
const owner = "owner@example.com"
const wednesday = Date.UTC(2026, 10, 11, 12)
const registeredName = "Codex Example Client"
const redirect = "http://127.0.0.1:37001/return"
const replay = new Replay()
const mails: Mail[] = []
const fetch = vi.fn<typeof globalThis.fetch>()
let base = ""
let clock = wednesday
let model = "test-sonnet"
let admin = new Client()
let close = async () => {}
const signals = createSignals({ key: "phc_example", secret, internalEmails: owner })

function serveWithSignals(session: Sql, deck: Sql, listen: DeckListen, now = () => clock) {
  return serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
    now,
    track: signals,
    instrumentMcp: signals.mcp,
    aira: {
      on: true,
      key: "test-key-not-real",
      secret,
      get model() {
        return model
      },
      transport: async (...args) => {
        clock += 137
        return replay.transport(...args)
      },
      log: () => undefined,
    },
  })
}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "signals-session")
  const deck = openPool(info.deck, "signals-deck")
  const listen = new DeckListen(info.listen)
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const served = await serveWithSignals(session, deck, listen)
  base = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
    await admin.end()
  }
})

beforeEach(() => {
  clock = wednesday
  model = "test-sonnet"
  fetch.mockReset().mockImplementation(async () => new Response())
  vi.stubGlobal("fetch", fetch)
})

afterEach(() => vi.unstubAllGlobals())
afterAll(async () => close())

function sign(email: string) {
  return signInByCode(base, mails, email)
}

function post(
  route: { path: string },
  cookie: string | undefined,
  body: unknown = {},
  headers: Record<string, string> = {},
) {
  return ask(base, "POST", route.path, body, cookie, headers)
}

function mcpAnalyticsEvents(): Record<string, any>[] {
  return fetch.mock.calls
    .filter(([url]) => !String(url).endsWith("/i/v0/e/"))
    .flatMap(([, options]) => {
      const body = options?.body
      const parsed = JSON.parse(
        typeof body === "string" ? body : gunzipSync(Buffer.from(body as Uint8Array)).toString(),
      )
      return Array.isArray(parsed.batch) ? parsed.batch : [parsed]
    })
}

function events(
  event: string,
  email: string,
  properties: (Record<string, unknown> & { readonly timestamp?: string })[],
) {
  const sent = fetch.mock.calls
    .filter(([url]) => String(url).endsWith("/i/v0/e/"))
    .map(([, options]) => JSON.parse(String(options?.body)))
    .filter((one) => one.event === event)
  expect(sent).toEqual(
    properties.map(({ timestamp, ...allowed }) => ({
      api_key: "phc_example",
      event,
      distinct_id: createHmac("sha256", secret).update(email).digest("hex"),
      ...(timestamp === undefined ? {} : { timestamp }),
      properties: {
        ...allowed,
        commit: "unknown",
        version: productVersion,
        internal: email === owner,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    })),
  )
}

it("reports only the slide count and format for a signed-in export", async () => {
  const email = "exporter@example.com"
  const cookie = await sign(email)

  expect((await post(deckExportRoute, undefined, { slides: 3 })).status).toBe(401)
  for (const body of [{}, { slides: 0 }, { slides: 1.5 }, { slides: "3" }, { slides: limits.slides + 1 }]) {
    expect((await post(deckExportRoute, cookie, body)).status).toBe(400)
  }
  expect((await post(deckExportRoute, cookie, { slides: 3, title: "Private" })).status).toBe(400)
  expect((await post(deckExportRoute, cookie, { slides: 3, format: "key" })).status).toBe(400)
  events("deck_exported", email, [])

  expect((await post(deckExportRoute, cookie, { slides: 3 })).status).toBe(200)
  expect((await post(deckExportRoute, cookie, { slides: 2, format: "pptx" })).status).toBe(200)
  events("deck_exported", email, [
    { slides: 3, format: "pdf" },
    { slides: 2, format: "pptx" },
  ])
})

it("counts the first verified code as a signup, once across sign-ins", async () => {
  const first = await post(signInRoutes.email, undefined, { email: owner })
  expect(first.status).toBe(202)
  const asked = cookieFrom(first.headers)
  events("signed_up", owner, [])
  const { code } = readSignInMail(mails.at(-1)?.text ?? "")
  expect((await post(signInRoutes.code, asked, { email: owner, code })).status).toBe(200)
  const again = await post(signInRoutes.email, asked, { email: owner })
  expect(again.json).toEqual(first.json)
  const nextCode = readSignInMail(mails.at(-1)?.text ?? "").code
  expect((await post(signInRoutes.code, asked, { email: owner, code: nextCode })).status).toBe(200)
  events("signed_up", owner, [{}])
})

it("counts a new account verified by link only once", async () => {
  const email = "link@example.com"
  const asked = cookieFrom((await post(signInRoutes.email, undefined, { email })).headers)
  const { link } = readSignInMail(mails.at(-1)?.text ?? "")
  const target = new URL(link)
  expect((await ask(base, "GET", `${target.pathname}${target.search}`, undefined, asked)).headers.location).toBe("/")
  await sign(email)
  events("signed_up", email, [{}])
})

it.each(["web", "aira"])("counts each %s deck only when inserted", async (source) => {
  const email = `${source}-deck@example.com`
  const cookie = await sign(email)
  const body = { deck: `${source}-signal-deck`, ...(source === "aira" ? { source } : {}) }
  const created = await Promise.all([post(doomRoutes.create, cookie, body), post(doomRoutes.create, cookie, body)])
  for (const reply of created) expect(reply.json).toMatchObject({ ok: true })
  events("deck_created", email, [{ source }])
})

it("counts the first waitlist join across concurrent requests", async () => {
  const email = "waitlist@example.com"
  const cookie = await sign(email)
  const joined = await Promise.all([post(creditsRoutes.waitlist, cookie), post(creditsRoutes.waitlist, cookie)])
  for (const reply of joined) expect(reply.json).toMatchObject({ ok: true, waitlisted: true })
  events("credits_waitlist_joined", email, [{}])
})

function turn(cookie: string) {
  return post(
    airaRoutes.turn,
    cookie,
    { deck: "signal-deck", messages: [{ role: "user", content: "Private prompt" }] },
    {
      [countryHeader]: "VN",
    },
  )
}

it("captures the committed Aira charge, elapsed time, outcome and model", async () => {
  const email = "turn@example.com"
  replay.play({ name: "turn.sse" })
  const reply = await turn(await sign(email))
  expect(reply.status).toBe(200)
  expect(reply.text).toContain('"type":"end","ok":true')
  events("aira_turn_completed", email, [
    {
      outcome: "settled",
      cost_cents: 0.1904,
      latency_ms: 137,
      model: "test-sonnet",
      timestamp: new Date(wednesday + 137).toISOString(),
    },
  ])
  expect(JSON.stringify(fetch.mock.calls)).not.toContain("Private prompt")
})

it("reports a stale turn once with its original model even when its stream later settles", async () => {
  const email = "stale-turn@example.com"
  const cookie = await sign(email)
  replay.play({ name: "turn.sse", holdAfter: 2 }, { name: "turn.sse" })
  const reached = replay.hold()
  const first = turn(cookie)
  try {
    await reached
    events("aira_turn_completed", email, [])
    clock = wednesday + staleTurn
    model = "replacement-sonnet"
    expect((await turn(cookie)).text).toContain('"type":"end","ok":true')
  } finally {
    replay.release()
    await first
  }
  const { rows } = await admin.query<{ outcome: string; charged: string; ceiling: string }>(
    "select outcome, charged, ceiling from session.aira_turn where email = $1 order by started",
    [email],
  )
  const [dropped, settled] = rows
  expect(rows).toHaveLength(2)
  expect(dropped).toMatchObject({ outcome: "dropped", charged: dropped?.ceiling })
  expect(settled).toMatchObject({ outcome: "settled", charged: "1904000" })
  events("aira_turn_completed", email, [
    {
      outcome: "dropped",
      cost_cents: Number(dropped?.charged) / 10_000_000,
      latency_ms: staleTurn,
      model: "test-sonnet",
      timestamp: new Date(wednesday + staleTurn).toISOString(),
    },
    {
      outcome: "settled",
      cost_cents: 0.1904,
      latency_ms: 137,
      model: "replacement-sonnet",
      timestamp: new Date(wednesday + staleTurn + 137).toISOString(),
    },
  ])
})

it.each([1, 2])("closes and reports an abandoned turn once with %i API sweeper(s)", async (instances) => {
  const info = await postgresInfo()
  const deck = openPool(info.deck, "sweep-deck")
  const listen = new DeckListen(info.listen)
  const sessions = Array.from({ length: instances }, () => openPool(info.session, "sweep-session"))
  let sweepClock = wednesday
  const email = `abandoned-${instances}@example.com`
  const cookie = await sign(email)
  replay.play({ name: "turn.sse", holdAfter: 2 })
  const reached = replay.hold()
  const first = turn(cookie)
  const ended = new Date(wednesday + staleTurn)
  const turnRow = async () =>
    (
      await admin.query<{
        outcome: string
        charged: string | null
        ceiling: string
        ended: Date | null
        spent: string
        hold: string
        turn: string | null
      }>(
        `select outcome, charged, ceiling, ended, spent, hold, turn
         from session.aira_turn join session.aira_ledger using (email) where email = $1`,
        [email],
      )
    ).rows[0]
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  const startup = sessions.map((session) => once(session, "release"))
  const apis = await Promise.all(sessions.map((session) => serveWithSignals(session, deck, listen, () => sweepClock)))
  try {
    await reached
    await Promise.all(startup)
    expect(await turnRow()).toMatchObject({ outcome: "open", ended: null })
    await admin.query("begin")
    try {
      await admin.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [email])
      sweepClock = Date.UTC(2026, 10, 18, 12)
      await vi.advanceTimersByTimeAsync(30_000)
      await expect
        .poll(async () => {
          const waiting = await admin.query<{ count: number }>(
            `select count(*)::int as count from pg_locks where locktype = 'advisory' and not granted
           and database = (select oid from pg_database where datname = current_database())`,
          )
          return waiting.rows[0]?.count
        })
        .toBe(instances)
    } finally {
      await admin.query("commit")
    }
    await expect.poll(turnRow).toMatchObject({ outcome: "dropped", ended })
  } finally {
    replay.release()
    await first
    await Promise.all(apis.map((api) => api.close()))
    vi.useRealTimers()
    await listen.close()
    await Promise.all([...sessions.map((session) => session.end()), deck.end()])
  }
  const closed = await turnRow()
  expect(closed).toMatchObject({ charged: closed?.ceiling, spent: closed?.ceiling, hold: "0", turn: null })
  events("aira_turn_completed", email, [
    {
      outcome: "dropped",
      cost_cents: Number(closed?.charged) / 10_000_000,
      latency_ms: staleTurn,
      model: "test-sonnet",
      timestamp: ended.toISOString(),
    },
  ])
})

it("counts a refused allowance without counting a turn", async () => {
  const email = "limit@example.com"
  const cookie = await sign(email)
  await admin.query("insert into session.aira_ledger (email,monday,spent) values ($1,$2,$3)", [
    email,
    new Date(Date.UTC(2026, 10, 9)),
    allowance,
  ])
  const reply = await turn(cookie)
  expect(reply.status).toBe(402)
  expect(reply.json).toMatchObject({ refusal: "allowance" })
  events("aira_limit_reached", email, [{}])
  events("aira_turn_completed", email, [])
})

function stringField(value: unknown, key: string): string {
  if (typeof value !== "object" || value === null) throw new Error(key)
  const field: unknown = Reflect.get(value, key)
  if (typeof field !== "string") throw new Error(key)
  return field
}

async function grant(cookie: string) {
  const client = await post(oauthRoutes.register, undefined, { client_name: registeredName, redirect_uris: [redirect] })
  const clientId = stringField(client.json, "client_id")
  const { verifier, challenge } = verifierPair()
  const approved = await post(oauthRoutes.approve, cookie, {
    client_id: clientId,
    redirect_uri: redirect,
    code_challenge: challenge,
    code_challenge_method: "S256",
  })
  const code = new URL(stringField(approved.json, "redirect")).searchParams.get("code") ?? ""
  return { code, clientId, verifier }
}

async function bearer(cookie: string) {
  const { code, clientId, verifier } = await grant(cookie)
  const exchanged = await askForm(base, oauthRoutes.token.path, {
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    client_id: clientId,
    redirect_uri: redirect,
  })
  return `Bearer ${stringField(exchanged.json, "access_token")}`
}

function tool(name: string, args: object, credentials: Record<string, string>) {
  const version = credentials["mcp-protocol-version"]
  const params = {
    name,
    arguments: args,
    ...(version === undefined
      ? {}
      : { _meta: { [PROTOCOL_VERSION_META_KEY]: version, [CLIENT_CAPABILITIES_META_KEY]: {} } }),
  }
  return post(
    mcpRoutes.mcp,
    credentials.cookie,
    { jsonrpc: "2.0", id: 1, method: "tools/call", params },
    {
      accept: "application/json, text/event-stream",
      ...credentials,
    },
  )
}

it("reports the registered client when an OAuth grant is approved", async () => {
  const email = "grant@example.com"
  await grant(await sign(email))
  events("mcp_connected", email, [{ client: registeredName }])
})

it("counts MCP-created decks and MCP tool results, including errors inside HTTP 200", async () => {
  const email = "mcp@example.com"
  const authorization = await bearer(await sign(email))
  const called = await tool(
    "airdesign_execute",
    { script: 'createDeck({name: "Private title"})' },
    { authorization, "user-agent": "PrivateAgent/1.0" },
  )
  expect(called.status).toBe(200)
  expect(called.text).toContain("Private title")
  const failed = await tool("airdesign_execute", {}, { authorization })
  expect(failed.status).toBe(200)
  expect(failed.text).toContain('"isError":true')
  await tool("private@example.com", {}, { authorization })
  const modern = await tool(
    "airdesign_execute",
    {},
    {
      authorization,
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/call",
      "mcp-name": "airdesign_execute",
    },
  )
  expect(modern.status, modern.text).toBe(200)
  expect(modern.text).toContain('"isError":true')
  events("deck_created", email, [{ source: "mcp" }])
  const thrown = await tool("airdesign_execute", { script: 'throw new Error("Private note")' }, { authorization })
  expect(thrown.text).toContain("Private note")
  events("mcp_tool_called", email, [
    { tool: "airdesign_execute", ok: true, client: registeredName, refusal: "none" },
    { tool: "airdesign_execute", ok: false, client: registeredName, refusal: "field" },
    { tool: "unknown", ok: false, client: registeredName, refusal: "unknown" },
    { tool: "airdesign_execute", ok: false, client: registeredName, refusal: "field" },
    { tool: "airdesign_execute", ok: false, client: registeredName, refusal: "script" },
  ])
  await signals.drain()
  const calls = mcpAnalyticsEvents().filter((one) => one.event === "$mcp_tool_call")
  expect(
    calls.map((one) => [
      one.distinct_id,
      one.properties.$mcp_tool_name,
      one.properties.$mcp_client_name,
      one.properties.$mcp_is_error,
    ]),
  ).toEqual(
    [true, false, false, false].map((ok) => [
      createHmac("sha256", secret).update(email).digest("hex"),
      "airdesign_execute",
      registeredName,
      !ok,
    ]),
  )
  for (const call of calls) expect(call.properties).not.toHaveProperty("$mcp_client_user_agent")
  expect(JSON.stringify(fetch.mock.calls)).not.toMatch(/Private title|private@example.com|Private note/)
  expect(JSON.stringify(mcpAnalyticsEvents())).not.toMatch(
    /Private title|private@example.com|Private note|mcp@example.com|PrivateAgent/,
  )
})

it("excludes MCP App view calls from agent tool events", async () => {
  const email = "view-tools@example.com"
  const cookie = await sign(email)
  const authorization = await bearer(cookie)
  const deck = "signal-view-deck"
  expect((await post(doomRoutes.create, cookie, { deck })).json).toMatchObject({ ok: true })
  for (const name of Object.values(viewTools)) {
    const reply = await tool(name, { deck }, { authorization })
    expect(reply.status).toBe(200)
    if (name === viewTools.open) expect(reply.text).toContain('"ok":true')
  }
  events("mcp_tool_called", email, [])
  await signals.drain()
  const views = new Set<string>(Object.values(viewTools))
  expect(mcpAnalyticsEvents().filter((one) => views.has(one.properties.$mcp_tool_name))).toEqual([])
})

it("counts a deck created through Aira's session tool call", async () => {
  const email = "aira-tool@example.com"
  const cookie = await sign(email)
  const called = await tool("airdesign_execute", { script: "createDeck()" }, { cookie })
  expect(called.status).toBe(200)
  events("deck_created", email, [{ source: "aira" }])
  events("mcp_tool_called", email, [{ tool: "airdesign_execute", ok: true, client: "Aira", refusal: "none" }])
})

it.each(["rejects", "hangs"])("saves a deck without waiting when PostHog %s", async (behavior) => {
  const cookie = await sign(`${behavior}@example.com`)
  let sent: AbortSignal | null | undefined
  fetch.mockImplementationOnce(async (_, options) => {
    sent = options?.signal
    if (behavior === "rejects") throw new Error("unreachable")
    return new Promise<Response>((_, reject) => {
      sent?.addEventListener("abort", () => reject(new Error("timeout")), { once: true })
    })
  })
  const reply = await post(doomRoutes.create, cookie, { deck: `${behavior}-deck` })
  expect(reply.json).toMatchObject({ ok: true })
  expect(sent).toMatchObject({ aborted: false })
  expect((await post(doomRoutes.open, cookie, { deck: `${behavior}-deck` })).json).toMatchObject({ ok: true })
})
