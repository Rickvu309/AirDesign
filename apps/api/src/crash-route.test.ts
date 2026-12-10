import { crashRoute, crashStackLimit } from "@airdesign/catalog"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"
import type { Crash } from "./signals/signals.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const publicOrigin = "https://studio.example"
const pageOrigin = publicOrigin
const day = 86_400_000
const mails: Mail[] = []
const reported: Crash[] = []
let clock = Date.UTC(2026, 11, 3, 12)
let base = ""
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const session = openPool(info.session, "crash-route-session")
  const deck = openPool(info.deck, "crash-route-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    publicOrigin,
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    now: () => clock,
    send: async (mail) => {
      mails.push(mail)
    },
    crash: (report) => {
      reported.push(report)
    },
  })
  base = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

beforeEach(() => {
  reported.length = 0
})

afterAll(async () => close())

const stack = `TypeError: lost\n    at render (${pageOrigin}/assets/index-B4x.js:1:2)`

function crash(cookie: string | undefined, body: unknown, headers: Record<string, string> = { origin: pageOrigin }) {
  return ask(base, "POST", crashRoute.path, body, cookie, headers)
}

it("refuses a signed-out report", async () => {
  const answer = await crash(undefined, { type: "TypeError", stack, handled: false })
  expect(answer.status).toBe(401)
  expect(reported).toEqual([])
})

it("hands a signed-in report to the crash sender as a web crash on the page's own origin", async () => {
  const email = "crash-one@example.com"
  const cookie = await signInByCode(base, mails, email)
  const answer = await crash(cookie, { type: "TypeError", stack, handled: true })
  expect(answer.status).toBe(204)
  expect(answer.text).toBe("")
  expect(reported).toEqual([{ source: "web", origin: pageOrigin, email, type: "TypeError", stack, handled: true }])
  reported.length = 0
  expect((await crash(cookie, { type: "TypeError", stack, handled: true }, {})).status).toBe(204)
  for (const origin of ["null", `${pageOrigin}/`, "studio.example", "chrome-extension://abcdef"]) {
    expect((await crash(cookie, { type: "TypeError", stack, handled: true }, { origin })).status).toBe(403)
  }
  expect(reported).toEqual([])
})

it("cuts a long stack, answers 204 to every readable report it does not pass on, and 413 past the body cap", async () => {
  const cookie = await signInByCode(base, mails, "crash-two@example.com")
  expect(
    (await crash(cookie, { type: "Error", stack: "x".repeat(crashStackLimit + 100), handled: false })).status,
  ).toBe(204)
  expect(reported.map((report) => report.stack.length)).toEqual([crashStackLimit])
  reported.length = 0
  for (const body of [
    {},
    { type: "Error", stack, handled: "no" },
    { type: "Error", stack, handled: true, message: "x" },
  ]) {
    expect((await crash(cookie, body)).status).toBe(204)
  }
  expect((await crash(cookie, { type: "Error", stack: "x".repeat(crashRoute.cap), handled: false })).status).toBe(413)
  expect(reported).toEqual([])
  expect((await crash(cookie, { type: "Error", handled: false })).status).toBe(204)
  expect(reported).toEqual([expect.objectContaining({ type: "Error", stack: "" })])
})

it("passes on thirty reports an account sends in a rolling day and drops the rest", async () => {
  const cookie = await signInByCode(base, mails, "crash-three@example.com")
  const other = await signInByCode(base, mails, "crash-four@example.com")
  for (let sent = 0; sent < 31; sent += 1) {
    clock += 60_000
    expect((await crash(cookie, { type: "Error", stack, handled: false })).status).toBe(204)
  }
  expect(reported).toHaveLength(30)
  expect((await crash(other, { type: "Error", stack, handled: false })).status).toBe(204)
  expect(reported).toHaveLength(31)
  clock += day - 30 * 60_000
  expect((await crash(cookie, { type: "Error", stack, handled: false })).status).toBe(204)
  expect(reported).toHaveLength(32)
})
