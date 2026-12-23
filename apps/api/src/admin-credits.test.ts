import {
  adminCreditRoutes,
  adminRoutes,
  creditsRoutes,
  mcpRoutes,
  onceMeta,
  readAdminCredits,
  readCredits,
} from "@airdesign/catalog"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { connected } from "./testing/filled-account.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const now = Date.UTC(2026, 10, 11, 12)
const mails: Mail[] = []
const cookies: Record<string, string> = {}
const unknown = "/admin/data/nothing-here"
let base = ""
let admin = new Client()
let close: (() => Promise<void>)[] = []

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const session = openPool(info.session, "admin-credits-session")
  const deck = openPool(info.deck, "admin-credits-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    now: () => now,
    send: async (mail) => {
      mails.push(mail)
    },
    admin: {
      settings: {
        emails: ["owner@example.com"],
        sentry: undefined,
        posthog: undefined,
        github: undefined,
        intercom: undefined,
        linear: undefined,
      },
      team: [],
    },
  })
  base = served.base
  close.push(async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
  })
  for (const email of ["owner@example.com", "ana@example.com"]) cookies[email] = await signInByCode(base, mails, email)
}, 120_000)

afterAll(async () => {
  for (const each of close) await each()
  close = []
  await admin.end()
})

async function person(name: string) {
  const email = `${name}${String(Math.random()).slice(2, 10)}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
  return email
}

const post = (path: string, body: unknown, cookie = cookies["owner@example.com"]) =>
  ask(base, "POST", path, body, cookie)

function shape(reply: { status: number; headers: Record<string, unknown>; text: string }) {
  const { date: _date, ...headers } = reply.headers
  return { status: reply.status, headers, text: reply.text }
}

describe("an admin's credit routes", () => {
  it("answer everyone who is not an admin exactly what an unknown address answers, and change nothing", async () => {
    const email = await person("gate")
    for (const route of Object.values(adminCreditRoutes)) {
      const body = { email, cents: 500, entry: "1", once: "gate" }
      for (const cookie of [cookies["ana@example.com"], undefined, "session=not-a-real-token"]) {
        const answered = shape(await ask(base, "POST", route.path, body, cookie))
        expect(answered).toEqual(shape(await ask(base, "POST", unknown, body, cookie)))
        expect(answered.status).toBe(404)
      }
    }
    expect((await admin.query("select 1 from session.credit_history where email=$1", [email])).rowCount).toBe(0)
  })

  it("add once, take back what is left, and answer the admin's view of the person's credits", async () => {
    const email = await person("page")
    const add = { email: email.toUpperCase(), cents: 1000, note: "For the beta", once: "page-add" }
    const replies = await Promise.all([post(adminCreditRoutes.add.path, add), post(adminCreditRoutes.add.path, add)])
    expect(replies.map((reply) => [reply.status, reply.headers["cache-control"]])).toEqual([
      [200, "no-store"],
      [200, "no-store"],
    ])
    const added = readAdminCredits(replies[0]?.json)
    expect(added).toMatchObject({
      credits: 1000,
      creditHistory: [{ kind: "added", cents: 1000, note: "For the beta", by: "owner@example.com", left: 1000 }],
    })
    const entry = added!.creditHistory[0]!.id
    const back = await post(adminCreditRoutes.takeBack.path, { email, entry, once: "page-back" })
    expect([back.status, readAdminCredits(back.json)?.credits]).toEqual([200, 0])
    expect(readAdminCredits(back.json)?.creditHistory[0]).toMatchObject({ kind: "taken back", cents: -1000, entry })
    expect((await post(adminCreditRoutes.takeBack.path, { email, entry, once: "page-again" })).json).toEqual({
      ok: false,
      refusal: "spent",
    })
    const view = await post(adminRoutes.person.path, { hideTeam: false, email })
    expect(view.json).toMatchObject({ credits: 0, creditHistory: readAdminCredits(back.json)?.creditHistory })
  })

  it("refuse a malformed ask and an unknown person like the person view does", async () => {
    const email = await person("bad")
    for (const [route, body] of [
      [adminCreditRoutes.add, { email, cents: 10_001, once: "a" }],
      [adminCreditRoutes.add, { email, cents: 0, once: "a" }],
      [adminCreditRoutes.add, { email, cents: 100, note: "n".repeat(141), once: "a" }],
      [adminCreditRoutes.add, { email, cents: 100 }],
      [adminCreditRoutes.takeBack, { email, entry: "x", once: "a" }],
    ] as const)
      expect((await post(route.path, body)).status).toBe(400)
    expect((await post(adminCreditRoutes.takeBack.path, { email, entry: "1", once: "a" })).json).toEqual({
      ok: false,
      refusal: "entry",
    })
    const nobody = await post(adminCreditRoutes.add.path, { email: "nobody@example.com", cents: 100, once: "a" })
    expect(shape(nobody)).toEqual(shape(await post(unknown, { email: "nobody@example.com" })))
  })

  it("show the person what was added and taken back, never who did it", async () => {
    const add = { email: "ana@example.com", cents: 700, note: "Welcome", once: "own" }
    expect((await post(adminCreditRoutes.add.path, add)).status).toBe(200)
    const own = await post(creditsRoutes.read.path, {}, cookies["ana@example.com"])
    expect(readCredits((own.json as { credits: unknown }).credits)?.history[0]).toMatchObject({
      kind: "added",
      cents: 700,
      note: "Welcome",
    })
    expect(own.text).not.toContain("owner@example.com")
  })
})

async function agentOf(cookie: string, caller: "aira" | "grant") {
  const headers =
    caller === "aira"
      ? { cookie }
      : { authorization: `Bearer ${(await connected({ base, mails, store: undefined as never }, cookie)).access}` }
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), { requestInit: { headers } }),
  )
  close.unshift(() => client.close())
  return async (args: unknown, once?: string) =>
    (
      await client.callTool({
        name: "airdesign_execute",
        arguments: args as Record<string, unknown>,
        ...(once === undefined ? {} : { _meta: { [onceMeta]: once } }),
      })
    ).structuredContent as Record<string, unknown>
}

const renamed = (answer: unknown) => JSON.parse(JSON.stringify(answer).replaceAll("stiderc", "credits")) as unknown

describe.each(["aira", "grant"] as const)("an admin's agent over %s", (caller) => {
  it("adds and takes back through the page's own server code, once per call", async () => {
    const email = await person(`agent${caller}`)
    const call = await agentOf(cookies["owner@example.com"]!, caller)
    const script = `credits({ email: "${email}", add: 300, note: "Thanks" })`
    const added = await call({ script }, `add-${caller}`)
    expect(await call({ script }, `add-${caller}`)).toEqual(added)
    expect(added.result).toMatchObject({
      credits: 300,
      creditHistory: [{ kind: "added", cents: 300, note: "Thanks", by: "owner@example.com", left: 300 }],
    })
    const entry = (added.result as { creditHistory: { id: string }[] }).creditHistory[0]!.id
    const back = await call({ script: `credits({ email: "${email}", takeBack: "${entry}" })` })
    expect(back.result).toMatchObject({
      credits: 0,
      creditHistory: [
        { kind: "taken back", cents: -300, entry },
        { kind: "added", left: 0 },
      ],
    })
    const page = await post(adminRoutes.person.path, { hideTeam: true, email })
    expect(page.json).toMatchObject(back.result as object)
    expect(await call({ script: `credits({ email: "${email}", takeBack: "${entry}" })` })).toMatchObject({
      ok: false,
      refusal: "field",
      field: "takeBack",
    })
    expect(await call({ script: `credits({ email: "nobody@example.com", add: 100 })` })).toMatchObject({
      ok: false,
      refusal: "field",
      field: "email",
    })
  })

  it("gives a non-admin's agent what a missing function gives", async () => {
    const call = await agentOf(cookies["ana@example.com"]!, caller)
    for (const script of ['credits({ email: "ana@example.com", add: 100 })', "typeof credits"])
      expect(await call({ script })).toEqual(renamed(await call({ script: script.replace("credits", "stiderc") })))
  })
})
