import { createHmac } from "node:crypto"
import { afterEach, expect, expectTypeOf, it, vi } from "vitest"
import { productVersion } from "@airdesign/catalog"
import { createSignals, refusalOf, type Signal } from "./signals.js"

const secret = "test-user-secret-not-real"
const key = "phc_example"
const email = "owner@example.com"
const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"
const distinct_id = createHmac("sha256", secret).update(email).digest("hex")

const events = [
  { event: "signed_up", properties: {} },
  { event: "deck_created", properties: { source: "web" } },
  { event: "deck_exported", properties: { slides: 7, format: "pdf" } },
  {
    event: "aira_turn_completed",
    properties: { outcome: "settled", cost_cents: 0.4, latency_ms: 123, model: "test-model" },
  },
  { event: "aira_limit_reached", properties: {} },
  { event: "credits_waitlist_joined", properties: {} },
  { event: "pro_waitlist_joined", properties: {} },
  { event: "pro_waitlist_left", properties: {} },
  { event: "mcp_connected", properties: { client: "Example Client" } },
  {
    event: "mcp_tool_called",
    properties: { tool: "airdesign_execute", ok: false, client: "Example Client", refusal: "script" },
  },
  { event: "feedback_sent", properties: { from: "agent" } },
  { event: "deck_client", properties: { format: "none", surface: "app" } },
  { event: "thread_delay", properties: { worst_ms: 41, p50_ms: 20, p99_ms: 39, held: 0 } },
  {
    event: "thread_held",
    properties: { held_ms: 2_412, cpu_ms: 2_398, route: "any /mcp", tool: "airdesign_execute", running: 1 },
  },
  {
    event: "truth_broken",
    properties: { invariant: "redraw-keeps-hand", kind: "changed", block: "butterfly", count: 2 },
  },
  {
    event: "space_used",
    properties: {
      database: 349_000_000,
      edits: 204_000_000,
      layers: 128_000_000,
      edits_past_undo: 182_000_000,
      pictures_in_edits: 90_000_000,
      pictures_in_layers: 60_000_000,
      originals: 60_000_000,
      originals_unused: 1_000_000,
      hidden_inner_shadow_layers: 12,
      hidden_inner_shadow_decks: 3,
    },
  },
] satisfies readonly Signal[]

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it("sends exactly the sixteen personless event payloads, each with the commit and version it was built from", () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response())
  vi.stubGlobal("fetch", fetch)
  const timeout = vi.spyOn(AbortSignal, "timeout")
  const track = createSignals({ key, secret, commit, internalEmails: " another@example.com, OWNER@example.com " })
  expectTypeOf<Signal["event"]>().toEqualTypeOf<(typeof events)[number]["event"]>()
  for (const signal of events) track(email, signal)
  expect(fetch).toHaveBeenCalledTimes(events.length)
  expect(timeout.mock.calls).toEqual(events.map(() => [2_000]))
  for (const [index, signal] of events.entries()) {
    const [url, options] = fetch.mock.calls[index] ?? []
    expect(url).toBe("https://us.i.posthog.com/i/v0/e/")
    expect(options).toMatchObject({
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: expect.any(AbortSignal),
    })
    expect(JSON.parse(String(options?.body))).toEqual({
      api_key: key,
      event: signal.event,
      distinct_id,
      properties: {
        ...signal.properties,
        commit,
        version: productVersion,
        internal: true,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    })
  }
  expect(JSON.stringify(fetch.mock.calls)).not.toContain(email)
})

it("rejects unlisted names and properties at the send boundary", () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response())
  vi.stubGlobal("fetch", fetch)
  const track = createSignals({ key, secret })
  expectTypeOf<{ event: "unknown"; properties: {} }>().not.toExtend<Signal>()
  expectTypeOf<{ event: "signed_up"; properties: { email: string } }>().not.toExtend<Signal>()
  type UnlistedProperty = { event: "deck_created"; properties: { source: "web"; title: string } }
  expectTypeOf<UnlistedProperty>().not.toExtend<Parameters<typeof track<UnlistedProperty>>[1]>()
  Reflect.apply(track, undefined, [email, { event: "unknown", properties: {} }])
  Reflect.apply(track, undefined, [email, { event: "__proto__", properties: {} }])
  Reflect.apply(track, undefined, [email, { event: "signed_up", properties: { email } }])
  Reflect.apply(track, undefined, [email, { event: "deck_created", properties: { source: "web", title: "private" } }])
  Reflect.apply(track, undefined, [email, { event: "deck_created", properties: { source: "private" } }])
  Reflect.apply(track, undefined, [email, { event: "deck_created", properties: {} }])
  const called = { tool: "airdesign_execute", ok: false, client: "Example Client", refusal: "script" }
  Reflect.apply(track, undefined, [email, { event: "mcp_tool_called", properties: { ...called, note: "private" } }])
  Reflect.apply(track, undefined, [email, { event: "mcp_tool_called", properties: { ...called, refusal: "Private" } }])
  const held = { held_ms: 2_412, cpu_ms: 2_398, route: "any /mcp", tool: "airdesign_execute", running: 1 }
  Reflect.apply(track, undefined, [
    undefined,
    { event: "thread_held", properties: { ...held, route: "GET /p/Qx7_kP2mZr9a?x=1" } },
  ])
  Reflect.apply(track, undefined, [
    undefined,
    { event: "thread_held", properties: { ...held, tool: "Rewrite the plan" } },
  ])
  const broken = { invariant: "numbers-follow-data", kind: "printed", block: "bar", count: 1 }
  for (const leak of [
    { block: "Revenue by region" },
    { block: "deck/revenue" },
    { block: "layer_9f2c" },
    { kind: "4242.42" },
    { invariant: "owner@example.com" },
    { count: "4242.42" },
    { deck: "d1" },
  ])
    Reflect.apply(track, undefined, [undefined, { event: "truth_broken", properties: { ...broken, ...leak } }])
  expect(fetch).not.toHaveBeenCalled()
})

it("reports none for a call that succeeded and a refusal code only when it is short and lowercase", () => {
  expect(refusalOf(true, undefined)).toBe("none")
  expect(refusalOf(false, "script")).toBe("script")
  expect(refusalOf(false, "unknown")).toBe("unknown")
  expect(refusalOf(false, `a${"-_9".repeat(13)}`)).toBe(`a${"-_9".repeat(13)}`)
  for (const odd of ["Script", "two words", "a".repeat(41), "", "9lives", "note: private@example.com"]) {
    expect(refusalOf(false, odd)).toBe("other")
  }
})

it("does nothing without a project key", () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal("fetch", fetch)
  createSignals({ secret })(email, { event: "signed_up", properties: {} })
  expect(fetch).not.toHaveBeenCalled()
})

it("waits during shutdown for in-flight sends and finishes as soon as they do", async () => {
  vi.useFakeTimers()
  let reply = () => {}
  const sending = new Promise<Response>((resolve) => {
    reply = () => resolve(new Response())
  })
  vi.stubGlobal("fetch", vi.fn<typeof globalThis.fetch>().mockReturnValue(sending))
  const signals = createSignals({ key, secret })
  expect(signals(email, { event: "signed_up", properties: {} })).toBeUndefined()
  const finished = vi.fn()
  const drained = signals.drain().then(finished)
  await vi.advanceTimersByTimeAsync(1_999)
  expect(finished).not.toHaveBeenCalled()
  reply()
  await drained
  expect(finished).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it("finishes waiting at two seconds when a send never settles", async () => {
  vi.useFakeTimers()
  vi.stubGlobal("fetch", vi.fn<typeof globalThis.fetch>().mockReturnValue(new Promise<Response>(() => {})))
  const signals = createSignals({ key, secret })
  signals(email, { event: "signed_up", properties: {} })
  const finished = vi.fn()
  const drained = signals.drain().then(finished)
  await vi.advanceTimersByTimeAsync(1_999)
  expect(finished).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(finished).toHaveBeenCalledOnce()
  await drained
})

it("counts an older client by its number and where it asked from, and a visitor with no account as no one", () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response())
  vi.stubGlobal("fetch", fetch)
  const track = createSignals({ key, secret, internalEmails: email })
  track(undefined, { event: "deck_client", properties: { format: "0", surface: "guest" } })
  for (const properties of [
    { format: "1.5", surface: "app" },
    { format: "none", surface: "agent" },
    { format: "none", surface: "app", deck: "d1" },
  ])
    track(email, { event: "deck_client", properties } as never)
  expect(fetch.mock.calls.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([
    {
      api_key: key,
      event: "deck_client",
      distinct_id: "airdesign-api",
      properties: {
        format: "0",
        surface: "guest",
        commit: "unknown",
        version: productVersion,
        internal: false,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    },
  ])
})
