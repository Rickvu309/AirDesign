import {
  adminFeedbackChange,
  adminRoutes,
  adminServiceRoute,
  mcpRoutes,
  onceMeta,
  readAdminFeedback,
  readAdminOverview,
  readAdminPerson,
  readOverviewService,
} from "@airdesign/catalog"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { connected } from "./testing/filled-account.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const now = Date.UTC(2026, 10, 11, 12)
const hour = 3_600_000
const unknown = "/admin/data/nothing-here"
const missing = "3f1c2a8e-5b8c-4b51-a4e1-2f1d0e9b7c11"
const mails: Mail[] = []
const cookies: Record<string, string> = {}
let base = ""
const linearAsks: number[] = []
let clock = now
let admin = new Client()
const close: (() => Promise<void>)[] = []

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const session = openPool(info.session, "admin-feedback-session")
  const deck = openPool(info.deck, "admin-feedback-deck")
  const listen = new DeckListen(info.listen)
  const off = { sentry: undefined, posthog: undefined, github: undefined, intercom: undefined, linear: "key" }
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
    admin: {
      settings: { emails: ["owner@example.com", "second@example.com"], ...off },
      team: ["Team@example.com"],
      fetch: async (_url, init) => {
        const { ids } = (JSON.parse(String(init?.body)) as { variables: { ids: string[] } }).variables
        linearAsks.push(ids.length)
        return Response.json({
          data: { issues: { nodes: ids.map((id) => ({ id, url: `https://linear.example.com/${id}` })) } },
        })
      },
    },
  })
  base = served.base
  close.push(async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
  })
  for (const email of ["owner@example.com", "second@example.com", "ana@example.com"])
    cookies[email] = await signInByCode(base, mails, email)
}, 120_000)

afterAll(async () => {
  for (const each of close) await each()
  await admin.end()
})

async function sent(email: string, text = "The chart is wrong", at = now - hour): Promise<string> {
  await admin.query("insert into session.account (email, name) values ($1, 'Bo Lind') on conflict do nothing", [email])
  const made = await admin.query<{ id: string }>(
    `insert into session.feedback (email, text, sender, page, app_commit, at)
     values ($1, $2, 'person', 'editor', 'abc1234', $3) returning id`,
    [email, text, new Date(at)],
  )
  return made.rows[0]!.id
}

const fresh = (name: string) => `${name}${String(Math.random()).slice(2, 10)}@example.com`

const post = (path: string, body: unknown, email = "owner@example.com") => ask(base, "POST", path, body, cookies[email])

const mark = (id: string, handled: boolean, once: string, email?: string) =>
  post(adminFeedbackChange.path, { id, handled, once }, email)

async function list(hideTeam = true) {
  const read = readAdminFeedback((await post(adminRoutes.feedback.path, { hideTeam })).json)
  if (read === undefined) throw new Error("The feedback page did not read")
  return read
}

async function placeOf(id: string) {
  const { open, handled } = await list()
  return {
    open: open.items.some((each) => each.id === id),
    handled: handled.items.find((each) => each.id === id)?.handled ?? null,
  }
}

function shape(reply: { status: number; headers: Record<string, unknown>; text: string }) {
  const { date: _date, ...headers } = reply.headers
  return { status: reply.status, headers, text: reply.text }
}

describe("the feedback page's routes", () => {
  it("answer everyone who is not an admin exactly what an unknown address answers, and change nothing", async () => {
    const id = await sent(fresh("gate"))
    const body = { id, handled: true, once: "gate" }
    for (const cookie of [cookies["ana@example.com"], undefined, "session=not-a-real-token"])
      for (const path of [adminFeedbackChange.path, adminRoutes.feedback.path]) {
        const answered = shape(await ask(base, "POST", path, body, cookie))
        expect(answered).toEqual(shape(await ask(base, "POST", unknown, body, cookie)))
        expect(answered.status).toBe(404)
      }
    expect(await placeOf(id)).toEqual({ open: true, handled: null })
  })

  it("list the full words, who sent them, from where and when, newest first", async () => {
    const email = fresh("words")
    const words = `Biểu đồ sai\n\n  - 図表が違います\n${"長".repeat(3_900)}`
    const older = await sent(email, "Older", now - 2 * hour)
    const id = await sent(email, words)
    const { open } = await list()
    const own = open.items.filter((each) => each.email === email)
    expect(own.map((each) => each.id)).toEqual([id, older])
    expect(own[0]).toEqual({
      id,
      at: new Date(now - hour).toISOString(),
      email,
      name: "Bo Lind",
      words,
      from: "person",
      page: "editor",
      version: "abc1234",
      issue: null,
      handled: null,
    })
  })

  it("leave the team out until asked, in the lists and in the count", async () => {
    const id = await sent("team@example.com")
    const [without, all] = [await list(true), await list(false)]
    expect(without.open.items.some((each) => each.id === id)).toBe(false)
    expect(all.open.items.some((each) => each.id === id)).toBe(true)
    expect(all.open.total).toBe(without.open.total + 1)
    expect([without.hidden, all.hidden]).toEqual([1, 1])
  })

  it("mark as handled, open again and keep who did it and when", async () => {
    const id = await sent(fresh("mark"))
    clock = now + 5_000
    const marked = await mark(id, true, "a1")
    clock = now
    const handled = { at: new Date(now + 5_000).toISOString(), by: "owner@example.com" }
    expect([marked.status, marked.json]).toEqual([200, { ok: true, handled }])
    expect(await placeOf(id)).toEqual({ open: false, handled })
    expect((await mark(id, false, "a2")).json).toEqual({ ok: true, handled: null })
    expect(await placeOf(id)).toEqual({ open: true, handled: null })
  })

  it("keep the first of two admins who mark at once", async () => {
    const id = await sent(fresh("race"))
    const replies = await Promise.all([mark(id, true, "r1"), mark(id, true, "r1", "second@example.com")])
    expect(replies.map((reply) => reply.status)).toEqual([200, 200])
    expect(replies[0]?.json).toEqual(replies[1]?.json)
    expect((await admin.query("select 1 from session.feedback_change where feedback = $1", [id])).rowCount).toBe(1)
  })

  it("never undo another admin's later change when a request is sent again", async () => {
    const id = await sent(fresh("again"))
    await mark(id, true, "first")
    await mark(id, false, "second", "second@example.com")
    expect((await mark(id, true, "first")).json).toEqual({ ok: true, handled: null })
    expect(await placeOf(id)).toEqual({ open: true, handled: null })
  })

  it("refuse a malformed ask, and say so when the feedback is gone", async () => {
    expect((await mark("not-an-id", true, "b")).status).toBe(400)
    const gone = await mark(missing, true, "b")
    expect([gone.status, gone.json]).toEqual([409, { ok: false, refusal: "gone" }])
  })

  it("take a handled item off Needs you and off the open count, and put it back when it opens again", async () => {
    const email = fresh("needs")
    const id = await sent(email)
    const overview = async () => {
      const read = readAdminOverview((await post(adminRoutes.overview.path, { hideTeam: true })).json)
      if (read === undefined) throw new Error("The overview did not read")
      const needs = read.needsYou.people.find((each) => each.email === email)?.needs.map((need) => need.kind) ?? []
      return { count: read.openFeedback, needs, shown: read.feedback.some((each) => each.id === id) }
    }
    const before = await overview()
    expect(before).toMatchObject({ needs: ["feedback"], shown: true })
    await mark(id, true, "n1")
    expect(await overview()).toEqual({ count: before.count - 1, needs: [], shown: false })
    await mark(id, false, "n2")
    expect(await overview()).toEqual(before)
  })

  it("keep handled feedback on the person's own page", async () => {
    const email = fresh("person")
    const id = await sent(email)
    await mark(id, true, "p1")
    const read = readAdminPerson((await post(adminRoutes.person.path, { hideTeam: true, email })).json)
    expect(read?.timeline.entries.filter((entry) => entry.kind === "feedback")).toMatchObject([
      { handled: { by: "owner@example.com" } },
    ])
  })

  it("answer without waiting for Linear, whose links come on their own for every item in both lists", async () => {
    const email = fresh("links")
    const ids: string[] = []
    for (let at = 0; at < 60; at += 1) ids.push(await sent(email, "Linked", now - at * 1000))
    await admin.query("update session.feedback set linear_issue = id where email = $1", [email])
    await mark(ids[59]!, true, "k1")
    linearAsks.length = 0
    const { open, handled } = await list()
    expect(linearAsks).toEqual([])
    expect(open.items.find((each) => each.id === ids[0])?.issue).toBe(ids[0]!)
    expect(handled.items.find((each) => each.id === ids[59])?.issue).toBe(ids[59]!)
    const read = async (service: string) => {
      const answer = readOverviewService(
        "linear",
        (await post(adminServiceRoute.path, { service, hideTeam: true })).json,
      )
      return new Map(answer?.links.map(({ issue, link }) => [issue, link]))
    }
    const links = await read("feedback-links")
    expect(ids.every((id) => links.get(id) === `https://linear.example.com/${id}`)).toBe(true)
    expect(linearAsks).toEqual([50, 10])
    const overview = readAdminOverview((await post(adminRoutes.overview.path, { hideTeam: true })).json)
    expect([...(await read("linear")).keys()].sort()).toEqual(
      overview?.feedback.flatMap((each) => each.issue ?? []).sort(),
    )
    expect(
      (await post(adminServiceRoute.path, { service: "feedback-links", hideTeam: true }, "ana@example.com")).status,
    ).toBe(404)
    const call = await agentOf(cookies["owner@example.com"]!, "aira")
    expect(
      (await call(`admin({ view: "feedback" }).open.items.find((each) => each.id === "${ids[0]!}").link`)).result,
    ).toBe(`https://linear.example.com/${ids[0]!}`)
  })

  it("go with the account when it is deleted", async () => {
    const email = fresh("leave")
    const id = await sent(email)
    await mark(id, true, "l1")
    await admin.query("delete from session.account where email = $1", [email])
    expect((await admin.query("select 1 from session.feedback_change where feedback = $1", [id])).rowCount).toBe(0)
    expect(await placeOf(id)).toEqual({ open: false, handled: null })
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
  return async (script: string, once?: string) =>
    (
      await client.callTool({
        name: "airdesign_execute",
        arguments: { script },
        ...(once === undefined ? {} : { _meta: { [onceMeta]: once } }),
      })
    ).structuredContent as Record<string, unknown>
}

describe.each(["aira", "grant"] as const)("an admin's agent over %s", (caller) => {
  it("reads the list, marks an item handled and opens it again, once per call", async () => {
    const id = await sent(fresh(caller))
    const call = await agentOf(cookies["owner@example.com"]!, caller)
    const found = `admin({ view: "feedback" }).open.items.filter((each) => each.id === "${id}").map((each) => each.words)`
    expect((await call(found)).result).toEqual(["The chart is wrong"])
    const script = `handleFeedback({ id: "${id}" })`
    const marked = await call(script, `mark-${caller}`)
    expect(marked.result).toEqual({ handled: { at: new Date(now).toISOString(), by: "owner@example.com" } })
    expect((await call(found)).result).toEqual([])
    expect((await call(`handleFeedback({ id: "${id}", handled: false })`)).result).toEqual({ handled: null })
    expect((await call(script, `mark-${caller}`)).result).toEqual({ handled: null })
    expect((await call(found)).result).toEqual(["The chart is wrong"])
    expect(await call(`handleFeedback({ id: "${missing}" })`)).toMatchObject({
      ok: false,
      refusal: "field",
      field: "id",
    })
  })

  it("gives a non-admin's agent what a missing function gives", async () => {
    const call = await agentOf(cookies["ana@example.com"]!, caller)
    for (const script of [`handleFeedback({ id: "${missing}" })`, "typeof handleFeedback"]) {
      const never = await call(script.replace("handleFeedback", "kcabdeeFeldnah"))
      expect(await call(script)).toEqual(
        JSON.parse(JSON.stringify(never).replaceAll("kcabdeeFeldnah", "handleFeedback")),
      )
    }
  })
})
