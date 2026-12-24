import {
  adminCreditRoutes,
  adminFeedbackChange,
  adminRoutes,
  mcpRoutes,
  readAdminChanges,
  readAdminPerson,
} from "@airdesign/catalog"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { connected } from "./testing/filled-account.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const now = Date.UTC(2026, 10, 11, 12)
const owner = "owner@example.com"
const leaver = "leaver@example.com"
const mails: Mail[] = []
const cookies: Record<string, string> = {}
let base = ""
let clock = now
let sends = 0
let admin = new Client()
let session: ReturnType<typeof openPool>
const close: (() => Promise<void>)[] = []

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  session = openPool(info.session, "admin-changes-session")
  const deck = openPool(info.deck, "admin-changes-deck")
  const listen = new DeckListen(info.listen)
  const off = { sentry: undefined, posthog: undefined, github: undefined, intercom: undefined, linear: undefined }
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    now: () => clock,
    send: async (mail) => {
      mails.push(mail)
    },
    admin: { settings: { emails: [owner, leaver], ...off }, team: ["team@example.com"] },
  })
  base = served.base
  close.push(async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
  })
  for (const email of [owner, leaver, "ana@example.com"]) cookies[email] = await signInByCode(base, mails, email)
}, 120_000)

afterAll(async () => {
  for (const each of close) await each()
  await admin.end()
})

const fresh = (name: string) => `${name}${String(Math.random()).slice(2, 10)}@example.com`
const once = () => `send-${String((sends += 1))}`

async function person(email: string): Promise<{ email: string; feedback: string }> {
  await admin.query("insert into session.account (email, name) values ($1, 'Bo Lind') on conflict do nothing", [email])
  const made = await admin.query<{ id: string }>(
    `insert into session.feedback (email, text, sender, page, app_commit, at)
     values ($1, $2, 'person', 'editor', 'abc1234', $3) returning id`,
    [email, `The chart is wrong ${"長".repeat(400)}`, new Date(now)],
  )
  return { email, feedback: made.rows[0]!.id }
}

const post = (path: string, body: unknown, by = owner) => ask(base, "POST", path, body, cookies[by])

async function done(path: string, body: object, by = owner) {
  clock += 1_000
  const reply = await post(path, { ...body, once: once() }, by)
  expect(reply.status).toBe(200)
  return reply.json as { creditHistory: { id: string }[] }
}

async function changes(email?: string) {
  const read = readAdminChanges((await post(adminRoutes.changes.path, { hideTeam: true })).json)
  if (read === undefined) throw new Error("The changes page did not read")
  return { total: read.total, items: read.items.filter((each) => email === undefined || each.email === email) }
}

async function agentOf(email: string, caller: "aira" | "grant") {
  const cookie = cookies[email]!
  const headers =
    caller === "aira"
      ? { cookie }
      : { authorization: `Bearer ${(await connected({ base, mails, store: undefined as never }, cookie)).access}` }
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), { requestInit: { headers } }),
  )
  close.unshift(() => client.close())
  return async (script: string) =>
    (await client.callTool({ name: "airdesign_execute", arguments: { script } })).structuredContent as Record<
      string,
      unknown
    >
}

function shape(reply: { status: number; headers: Record<string, unknown>; text: string }) {
  const { date: _date, ...headers } = reply.headers
  return { status: reply.status, headers, text: reply.text }
}

describe("the log of what admins change", () => {
  it("answers everyone who is not an admin exactly what an unknown address answers", async () => {
    const body = { hideTeam: true }
    for (const cookie of [cookies["ana@example.com"], undefined, "session=not-a-real-token"]) {
      const answered = shape(await ask(base, "POST", adminRoutes.changes.path, body, cookie))
      expect(answered).toEqual(shape(await ask(base, "POST", "/admin/data/nothing-here", body, cookie)))
      expect(answered.status).toBe(404)
    }
  })

  it("lists each change newest first with who, when, for whom and by hand", async () => {
    const { email, feedback } = await person(fresh("hand"))
    const start = clock
    const before = (await changes()).total
    const added = await done(adminCreditRoutes.add.path, { email, cents: 700, note: "For the beta" })
    await done(adminFeedbackChange.path, { id: feedback, handled: true }, leaver)
    await done(adminFeedbackChange.path, { id: feedback, handled: false })
    await done(adminCreditRoutes.takeBack.path, { email, entry: added.creditHistory[0]!.id })
    const { total, items } = await changes(email)
    const at = (step: number) => new Date(start + step * 1_000).toISOString()
    const shared = { email, name: "Bo Lind", agent: false }
    const words = `The chart is wrong ${"長".repeat(180)}…`
    expect(total).toBe(before + 4)
    expect(items.map(({ id: _id, ...item }) => item)).toEqual([
      { ...shared, at: at(4), by: owner, kind: "credits taken back", cents: 700, note: null },
      { ...shared, at: at(3), by: owner, kind: "feedback reopened", words },
      { ...shared, at: at(2), by: leaver, kind: "feedback handled", words },
      { ...shared, at: at(1), by: owner, kind: "credits added", cents: 700, note: "For the beta" },
    ])
    expect(new Set(items.map((item) => item.id)).size).toBe(4)
  })

  it("keeps one entry when a request is sent again, and none when a change is refused", async () => {
    const { email, feedback } = await person(fresh("again"))
    const add = { email, cents: 100, once: "twice" }
    await Promise.all([post(adminCreditRoutes.add.path, add), post(adminCreditRoutes.add.path, add)])
    const mark = { id: feedback, handled: true, once: "twice" }
    await Promise.all([post(adminFeedbackChange.path, mark), post(adminFeedbackChange.path, mark)])
    expect((await post(adminCreditRoutes.add.path, { email, cents: 0, once: "none" })).status).toBe(400)
    expect((await post(adminCreditRoutes.takeBack.path, { email, entry: "999999", once: "none" })).status).toBe(409)
    expect((await changes(email)).items.map((item) => item.kind).sort()).toEqual(["credits added", "feedback handled"])
  })

  it("changes nothing when the entry can't be kept", async () => {
    const { email } = await person(fresh("whole"))
    const added = await done(adminCreditRoutes.add.path, { email, cents: 400 })
    await admin.query("alter table session.credit_history add constraint full_log check (by_agent is null) not valid")
    try {
      const add = await post(adminCreditRoutes.add.path, { email, cents: 100, once: once() })
      const take = await post(adminCreditRoutes.takeBack.path, {
        email,
        entry: added.creditHistory[0]!.id,
        once: once(),
      })
      expect([add.status, take.status].every((status) => status >= 500)).toBe(true)
    } finally {
      await admin.query("alter table session.credit_history drop constraint full_log")
    }
    const read = readAdminPerson((await post(adminRoutes.person.path, { hideTeam: true, email })).json)
    expect(read?.credits).toBe(400)
    expect((await changes(email)).items).toHaveLength(1)
  })

  it("lists changes for the team even when the team is hidden, and leaves out what people spend", async () => {
    const { email } = await person("team@example.com")
    await done(adminCreditRoutes.add.path, { email, cents: 500 })
    await admin.query("insert into session.credit_history (email, once, at, cents) values ($1, 'r', now(), -500)", [
      email,
    ])
    expect((await changes(email)).items.map((item) => item.kind)).toEqual(["credits added"])
  })

  it("shows the newest 200 and counts them all", async () => {
    const { email } = await person(fresh("many"))
    const before = (await changes()).total
    await admin.query(
      `insert into session.credit_history (email, once, at, cents, kind, admin)
       select $1, 'many' || n, $2::timestamptz + n * interval '1 minute', 1, 'added', 'owner@example.com'
       from generate_series(1, 201) n`,
      [email, new Date(clock)],
    )
    const all = await changes()
    expect([all.total, all.items.length]).toEqual([before + 201, 200])
    expect(all.items.every((item) => item.email === email && item.agent === null)).toBe(true)
    await admin.query("delete from session.account where email = $1", [email])
  })

  it("lets the server add entries and never edit or delete them", async () => {
    for (const table of ["credit_history", "feedback_change"])
      for (const statement of [`update session.${table} set admin = 'x'`, `delete from session.${table}`])
        await expect(session.query(statement)).rejects.toThrow(/permission denied/)
  })

  it("forgets a person's email when their account is deleted, whether they were helped or helped others", async () => {
    const helped = await person(fresh("helped"))
    const kept = await person(fresh("kept"))
    for (const each of [helped, kept]) {
      await done(adminCreditRoutes.add.path, { email: each.email, cents: 300 }, leaver)
      await done(adminFeedbackChange.path, { id: each.feedback, handled: true }, leaver)
    }
    await admin.query("select session.delete_account($1)", [helped.email])
    await admin.query("select session.delete_account($1)", [leaver])
    expect((await changes(helped.email)).items).toEqual([])
    expect((await changes(kept.email)).items.map((item) => [item.kind, item.by])).toEqual([
      ["feedback handled", ""],
      ["credits added", ""],
    ])
    const stored = await admin.query<{ row: string }>(
      `select c::text as row from session.credit_history c union all select f::text from session.feedback_change f`,
    )
    for (const gone of [helped.email, leaver]) expect(stored.rows.filter(({ row }) => row.includes(gone))).toEqual([])
    const read = readAdminPerson((await post(adminRoutes.person.path, { hideTeam: true, email: kept.email })).json)
    expect(read).toMatchObject({ credits: 300, creditHistory: [{ by: "" }] })
    const told = read?.timeline.entries.filter(({ kind }) => kind === "credits" || kind === "feedback")
    expect(told?.toSorted((a, b) => a.kind.localeCompare(b.kind))).toMatchObject([
      { kind: "credits", by: "" },
      { kind: "feedback", handled: { by: "" } },
    ])
  })
})

describe.each(["aira", "grant"] as const)("an admin's agent over %s", (caller) => {
  it("leaves entries that name it as an agent, and reads the log", async () => {
    const { email, feedback } = await person(fresh(caller))
    const call = await agentOf(owner, caller)
    clock += 1_000
    await call(`credits({ email: "${email}", add: 200 })`)
    clock += 1_000
    await call(`handleFeedback({ id: "${feedback}" })`)
    const expected = [
      ["feedback handled", owner, true],
      ["credits added", owner, true],
    ]
    expect((await changes(email)).items.map((item) => [item.kind, item.by, item.agent])).toEqual(expected)
    const script = `admin({ view: "changes" }).items.filter((each) => each.email === "${email}").map((each) => [each.kind, each.by, each.agent])`
    expect((await call(script)).result).toEqual(expected)
  })

  it("gives a non-admin's agent what a missing function gives", async () => {
    const call = await agentOf("ana@example.com", caller)
    const never = await call(`nimda({ view: "changes" })`)
    expect(await call(`admin({ view: "changes" })`)).toEqual(
      JSON.parse(JSON.stringify(never).replaceAll("nimda", "admin")),
    )
  })
})
