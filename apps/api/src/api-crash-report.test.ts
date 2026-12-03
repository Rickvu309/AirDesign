import { signInRoutes } from "@airdesign/catalog"
import * as Sentry from "@sentry/node"
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest"
import { createSignals } from "./signals/signals.js"
import { ask, postgresInfo, serve } from "./testing/harness.js"
import { DeckListen, openPool } from "./index.js"

const email = "jane@example.com"
const failure = `mail provider refused ${email} for "Q3 Board Plan"`
const fetch = vi.fn<typeof globalThis.fetch>()
let base = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "api-crash-session")
  const deck = openPool(info.deck, "api-crash-deck")
  const listen = new DeckListen(info.listen)
  const signals = createSignals({ key: "phc_example", secret: "test-user-secret-not-real" })
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    send: async () => {
      throw new TypeError(failure)
    },
    track: signals,
    crash: signals.crash,
  })
  base = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetch.mockReset()
})

afterAll(async () => {
  await Sentry.close()
  await close()
})

function exceptions() {
  return fetch.mock.calls
    .map(([, options]) => JSON.parse(String(options?.body)))
    .filter((body) => body.event === "$exception")
}

it("reports a failing route as one api $exception without its message", async () => {
  fetch.mockResolvedValue(new Response())
  vi.stubGlobal("fetch", fetch)
  const answer = await ask(base, "POST", signInRoutes.email.path, { email })
  expect(answer.status).toBe(500)
  expect(answer.json).toEqual({ ok: false, refusal: "server" })
  const [sent, ...rest] = exceptions()
  expect(rest).toEqual([])
  expect(sent).toMatchObject({
    distinct_id: "airdesign-api",
    properties: {
      source: "api",
      internal: false,
      $exception_level: "error",
      $exception_list: [{ type: "TypeError", value: "TypeError", mechanism: { handled: true, synthetic: false } }],
    },
  })
  expect(sent.properties.$exception_list[0].stacktrace.frames).toContainEqual(
    expect.objectContaining({ filename: "apps/api/src/api-crash-report.test.ts", in_app: true }),
  )
  expect(JSON.stringify(fetch.mock.calls)).not.toMatch(/jane|Q3 Board Plan|mail provider/)
})

it("still answers the request when PostHog is down", async () => {
  fetch.mockRejectedValue(new TypeError("fetch failed"))
  vi.stubGlobal("fetch", fetch)
  vi.spyOn(process.stderr, "write").mockReturnValue(true)
  const answer = await ask(base, "POST", signInRoutes.email.path, { email })
  expect(answer.status).toBe(500)
  expect(answer.json).toEqual({ ok: false, refusal: "server" })
  expect(exceptions()).toHaveLength(1)
})

it("sends a failing route to Sentry once with its error and still reports to PostHog", async () => {
  const sentry: Sentry.ErrorEvent[] = []
  Sentry.init({
    dsn: "https://public@o1.ingest.us.sentry.io/2",
    defaultIntegrations: false,
    beforeSend: (event) => {
      sentry.push(event)
      return null
    },
  })
  fetch.mockResolvedValue(new Response())
  vi.stubGlobal("fetch", fetch)
  vi.spyOn(process.stderr, "write").mockReturnValue(true)
  const answer = await ask(base, "POST", signInRoutes.email.path, { email })
  expect(answer.status).toBe(500)
  expect(sentry.map(({ exception }) => exception?.values?.[0])).toEqual([
    expect.objectContaining({ type: "TypeError", value: failure }),
  ])
  expect(exceptions()).toHaveLength(1)
})
