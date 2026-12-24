import { randomUUID } from "node:crypto"
import { readAdminPerson, type AdminTimelineEntry } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { openAdminDesk, type AdminOptions } from "./admin/admin-data.js"
import { adminAgent } from "./admin/admin-credits.js"
import { trimHistory } from "./doom/history-trim.js"
import { advance } from "./oauth/grants.js"
import { postgresInfo } from "./testing/harness.js"
import { openPool, type Sql } from "./index.js"

const minute = 60_000
const day = 86_400_000
const now = Date.UTC(2026, 10, 11, 12)
const start = Date.UTC(2026, 10, 10, 9)
const at = (minutes: number) => new Date(start + minutes * minute).toISOString()

let admin = new Client()
let session: ReturnType<typeof openPool>
let deck: ReturnType<typeof openPool>

const services: AdminOptions["settings"] = {
  emails: ["kai@example.com"],
  sentry: { token: "sentry-not-real", org: "org", projects: ["web"] },
  posthog: { key: "phx-not-real", project: "42", host: "https://us.posthog.com" },
  github: undefined,
  intercom: { token: "intercom-not-real" },
  linear: "linear-not-real",
}
const off = { ...services, sentry: undefined, posthog: undefined, intercom: undefined, linear: undefined }

async function person(email: string, created: number) {
  await admin.query("insert into session.account (email, name, created) values ($1, 'Dee', $2)", [
    email,
    new Date(created),
  ])
}

async function file(owner: string, created: number, product = "deck"): Promise<string> {
  const id = randomUUID()
  await admin.query(
    `insert into deck.doom (id, owner, rev, name, slides, created, edited, product)
     values ($1, $2, 1, 'Secret merger plan', 3, $3, $3, $4)`,
    [id, owner, new Date(created), product],
  )
  return id
}

async function edits(deckId: string, author: object, times: readonly number[], more: object = {}) {
  for (const landed of times)
    await admin.query(
      `insert into deck.doom_edit (deck, rev, once, edit, landed)
       values ($1, (select coalesce(max(rev), 1) + 1 from deck.doom_edit where deck = $1), $2, $3, $4)`,
      [deckId, randomUUID(), JSON.stringify({ author, ...more }), new Date(landed)],
    )
}

async function turn(email: string, minutes: number, outcome: string, charged: number | null, request?: string) {
  await admin.query(
    `insert into session.aira_turn (id, email, outcome, input, ceiling, charged, started, ended, request)
     values ($1, $2, $3, 1, 1, $4, $5, $6, $7)`,
    [randomUUID(), email, outcome, charged, at(minutes), outcome === "open" ? null : at(minutes + 1), request],
  )
}

async function grant(email: string, name: string, connected: number): Promise<string> {
  const client = randomUUID()
  const id = randomUUID()
  await admin.query("insert into session.oauth_client (id, name, redirect_uris) values ($1, $2, '{}')", [client, name])
  await admin.query(
    `insert into session.oauth_grant
       (id, principal, code, generation, revoked, client_id, redirect_uri, challenge, code_hash, code_expires, connected)
     values ($1, $2, 'used', 1, false, $3, 'https://agent.example/back', 'c', $4, 0, $5)`,
    [id, email, client, randomUUID(), new Date(connected)],
  )
  return id
}

async function view(email: string, options: Partial<AdminOptions> = {}, clock = now) {
  const desk = openAdminDesk(
    { settings: off, team: [], userSecret: "test-user-secret-not-real-0123456789abcdef", ...options },
    () => clock,
    [],
  )
  const answer = await adminAgent(
    { session, deck },
    desk,
  )("kai@example.com")?.admin({
    view: "person",
    email,
    hideTeam: true,
  })
  if (answer === undefined || answer === "not-found" || !("services" in answer)) throw new Error("No one was found")
  const { services: told, ...page } = answer
  const read = readAdminPerson(JSON.parse(JSON.stringify(page)))
  if (read === undefined) throw new Error("The page cannot read this answer")
  return { ...read, services: told }
}

const kinds = (entries: readonly AdminTimelineEntry[]) => entries.map((entry) => entry.kind)

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  session = openPool(info.session, "admin-timeline-session")
  deck = openPool(info.deck, "admin-timeline-deck")

  await person("dee@example.com", start - 200 * day)
  const plan = await file("dee@example.com", start)
  const other = await file("dee@example.com", start + 5 * minute)
  await file("dee@example.com", start + 6 * minute, "page")
  const dee = { kind: "person", id: "tab-1" }
  await edits(plan, dee, [start + 10 * minute, start + 20 * minute])
  await edits(other, dee, [start + 45 * minute, start + 120 * minute])
  await edits(other, { kind: "person", id: "airdesign" }, [start + 300 * minute])
  await edits(plan, { kind: "agent", id: "k", run: "r1", name: "Claude" }, [start + 30 * minute])
  await edits(plan, { kind: "agent", id: "k", run: "r1" }, [start + 31 * minute])
  await edits(plan, { kind: "agent", id: "k", run: "r2", name: "Claude" }, [start + 40 * minute])
  await edits(plan, { kind: "agent", id: "k", run: "r2" }, [start + 200 * minute], { phase: "stop", writes: [] })
  await turn("dee@example.com", 50, "settled", 100)
  await turn("dee@example.com", 52, "settled", 250)
  await turn("dee@example.com", 54, "released", 0, "req-1")
  await turn("dee@example.com", 55, "released", 0)
  await turn("dee@example.com", 56, "dropped", 40)
  await turn("dee@example.com", 58, "open", null)
  await admin.query(
    `insert into session.credit_history (email, once, at, cents, kind, note, admin)
     values ('dee@example.com', 'o1', $1, 500, 'added', 'Sorry about that', 'kai@example.com')`,
    [at(60)],
  )
  await admin.query(
    `insert into session.feedback (email, text, sender, app_commit, at, linear_issue)
     values ('dee@example.com', E'It broke.\\nTwice.', 'person', 'test', $1, '8f1c2a8e-5b8c-4b51-a4e1-2f1d0e9b7c11')`,
    [at(62)],
  )
  await person("quiet@example.com", start - 400 * day)
  await person("gone@example.com", start - 200 * day)
  await edits(await file("gone@example.com", start - 150 * day), dee, [start - 150 * day])
  await person("host@example.com", start - 200 * day)
  await person("guest@example.com", start - 200 * day)
  const both = await file("host@example.com", start - 150 * day)
  const lent = await file("host@example.com", start - 150 * day)
  const runless = await file("host@example.com", start - 150 * day)
  await admin.query("update deck.doom set edited = $2 where id = $1", [both, at(20)])
  await admin.query(
    `insert into deck.edit_bytes (deck, account, bytes) values
       ($1, 'host@example.com', 9), ($1, 'guest@example.com', 9), ($2, 'host@example.com', 9), ($2, null, 9)`,
    [both, lent],
  )
  await edits(both, dee, [start, start + 10 * minute])
  await edits(lent, dee, [start + 200 * minute])
  await edits(runless, { kind: "agent", id: "k", name: "Claude" }, [start + 400 * minute])
  await person("busy@example.com", now - 100 * day)
  const busy = await file("busy@example.com", now - 100 * day)
  await admin.query(
    `insert into deck.doom_edit (deck, rev, once, edit, landed)
     select $1, 1 + n, gen_random_uuid()::text, '{"author":{"kind":"person","id":"t"}}',
       $2::timestamptz - make_interval(mins => n * 9)
     from generate_series(1, 14300) n where n % 10 >= 4`,
    [busy, new Date(now)],
  )
  await admin.query("update deck.doom set edited = $2 where id = $1", [busy, new Date(now)])
}, 120_000)

afterAll(async () => {
  await session.end()
  await deck.end()
  await admin.end()
})

describe("one person's timeline", () => {
  it("joins what the database knows, newest first, down to the sign-up", async () => {
    const { timeline } = await view("dee@example.com")
    expect(timeline.entries).toEqual([
      { kind: "edits", at: at(120), until: at(120), count: 1, files: 1 },
      { kind: "feedback", at: at(62), text: "It broke.\nTwice.", sender: "person", link: null },
      {
        kind: "credits",
        at: at(60),
        change: "added",
        cents: 500,
        note: "Sorry about that",
        by: "kai@example.com",
      },
      { kind: "aira", at: at(58), until: at(58), count: 1, outcome: "running", cost: 0 },
      { kind: "aira", at: at(55), until: at(57), count: 2, outcome: "cut short", cost: 40 },
      { kind: "aira", at: at(54), until: at(55), count: 1, outcome: "failed", cost: 0 },
      { kind: "aira", at: at(50), until: at(53), count: 2, outcome: "finished", cost: 350 },
      { kind: "agent", at: at(30), until: at(40), count: 2, files: 1, agent: "Claude" },
      { kind: "edits", at: at(10), until: at(45), count: 3, files: 2 },
      { kind: "files", at: at(6), until: at(6), count: 1, product: "page" },
      { kind: "files", at: at(0), until: at(5), count: 2, product: "deck" },
      { kind: "signed up", at: new Date(start - 200 * day).toISOString() },
    ])
  })

  it("never holds a deck's name", async () => {
    expect(JSON.stringify(await view("dee@example.com"))).not.toContain("Secret merger plan")
  })

  it("shows when an agent was connected and when it was disconnected", async () => {
    await person("agents@example.com", start - day)
    const id = await grant("agents@example.com", "Codex", start)
    await grant("agents@example.com", "Claude", start + minute)
    await advance(session as Sql, id, { command: "revoke" }, { issue: false })
    const { timeline, agents } = await view("agents@example.com", {}, Date.now())
    expect(timeline.entries.filter((entry) => entry.kind === "connected")).toEqual([
      { kind: "connected", at: at(1), agent: "Claude" },
      { kind: "connected", at: at(0), agent: "Codex" },
    ])
    expect(timeline.entries.filter((entry) => entry.kind === "disconnected")).toMatchObject([{ agent: "Codex" }])
    expect(agents.map((agent) => agent.name)).toEqual(["Claude"])
  })

  it("holds a person with nothing but a sign-up", async () => {
    const { timeline } = await view("quiet@example.com")
    expect(kinds(timeline.entries)).toEqual(["signed up"])
  })

  it("reaches back from a person's last visit, so someone long gone still has a story", async () => {
    const { timeline } = await view("gone@example.com")
    expect(kinds(timeline.entries)).toEqual(["edits", "files", "signed up"])
  })

  it("never tells one person's edits as another's in a file both have edited", async () => {
    const shared = { kind: "edits", at: at(0), until: at(10), count: 2, files: 1, shared: true }
    const withSomeoneGone = { kind: "edits", at: at(200), until: at(200), count: 1, files: 1, shared: true }
    const host = (await view("host@example.com")).timeline.entries
    const guest = (await view("guest@example.com")).timeline.entries
    expect(host.filter((entry) => entry.kind === "edits")).toEqual([withSomeoneGone, shared])
    expect(kinds(guest)).toEqual(["signed up"])
  })

  it("tells the same story after old edits lose their content", async () => {
    await person("trimmed@example.com", start - 200 * day)
    const old = await file("trimmed@example.com", start)
    await edits(old, { kind: "person", id: "tab-1" }, [start + 10 * minute, start + 20 * minute])
    await edits(old, { kind: "agent", id: "k", run: "r1", name: "Claude" }, [start + 30 * minute])
    await edits(old, { kind: "agent", id: "k", run: "r1" }, [start + 200 * minute], { phase: "stop", writes: [] })
    await edits(old, { kind: "person", id: "tab-1" }, [start + 300 * minute])
    const before = (await view("trimmed@example.com")).timeline.entries
    await admin.query("update deck.doom set rev = 6, trimmed = 1 where id = $1", [old])
    await trimHistory(deck, old)
    const emptied = await admin.query("select 1 from deck.doom_edit where deck = $1 and edit ? 'trimmed'", [old])
    expect(emptied.rows.length).toBeGreaterThanOrEqual(4)
    expect(kinds(before)).toEqual(["edits", "agent", "edits", "files", "signed up"])
    expect((await view("trimmed@example.com")).timeline.entries).toEqual(before)
  })

  it("holds an agent's edit that names no run", async () => {
    const { timeline } = await view("host@example.com")
    expect(timeline.entries).toContainEqual({
      kind: "agent",
      at: at(400),
      until: at(400),
      count: 1,
      files: 1,
      agent: "Claude",
    })
  })

  it("holds a person who came back 16 times a day for 90 days", async () => {
    const { timeline } = await view("busy@example.com")
    const edited = timeline.entries.filter((entry) => entry.kind === "edits")
    expect(edited).toHaveLength(1430)
    expect(edited.every((entry) => entry.count === 6)).toBe(true)
    expect(timeline).toMatchObject({ cut: false, since: "2026-08-13T00:00:00.000Z" })
  })
})

describe("the services in a timeline", () => {
  const issue = {
    id: "77",
    title: "TypeError: x is undefined at run (/app/server.js:12:3)",
    project: { slug: "web" },
    lastSeen: at(500),
    permalink: "https://org.sentry.io/issues/77/",
  }
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
  const answers = (url: string, body: string): Response => {
    if (url.includes("/issues/77/events/"))
      return json([{ dateCreated: at(46) }, { dateCreated: at(44) }, { dateCreated: at(119) }])
    if (url.includes("sentry.io")) return json([issue])
    if (url.includes("linear.app"))
      return json({
        data: {
          issues: {
            nodes: [{ id: "8f1c2a8e-5b8c-4b51-a4e1-2f1d0e9b7c11", url: "https://linear.app/team/issue/FB-1/broke" }],
          },
        },
      })
    if (url.includes("posthog"))
      return json({
        results: body.includes("session_replay")
          ? [["s1", at(9), 2400]]
          : [
              [at(47), "deck_exported"],
              [at(48), "something_new"],
            ],
      })
    if (url.endsWith("/me")) return json({ app: { id_code: "abc" } })
    if (url.endsWith("/contacts/search")) return json({ data: [{ id: "c1" }] })
    return json({ total_count: 1, conversations: [{ id: "9", updated_at: start / 1000 + 63 * 60, title: "Help" }] })
  }

  it("puts replays, exports, errors and support among the events of their own time", async () => {
    const asked: string[] = []
    const read = await view("dee@example.com", {
      settings: services,
      fetch: async (url, init) => {
        asked.push(url)
        return answers(url, String(init.body))
      },
    })
    expect(kinds(read.timeline.entries)).toEqual([
      "edits",
      "error",
      "support",
      "feedback",
      "credits",
      "aira",
      "aira",
      "aira",
      "aira",
      "did",
      "error",
      "agent",
      "edits",
      "replay",
      "files",
      "files",
      "signed up",
    ])
    expect(read.timeline.entries.filter((entry) => entry.kind === "error")).toEqual([
      expect.objectContaining({ at: at(119), count: 1 }),
      {
        kind: "error",
        at: at(44),
        until: at(46),
        count: 2,
        title: "TypeError: x is undefined",
        project: "web",
        link: "https://org.sentry.io/issues/77/",
      },
    ])
    expect(read.timeline.entries.find((entry) => entry.kind === "feedback")).toMatchObject({
      link: "https://linear.app/team/issue/FB-1/broke",
    })
    expect(read.services).toEqual({
      sentry: { state: "live" },
      posthog: { state: "live" },
      intercom: { state: "live" },
    })
    const events = new URL(asked.find((url) => url.includes("/77/events/")) ?? "")
    expect(events.searchParams.get("query")).toBe('user.email:"dee@example.com"')
  })

  it("keeps every other row when a service is slow, broken or off", async () => {
    const stored = kinds((await view("dee@example.com")).timeline.entries)
    const read = await view("dee@example.com", {
      settings: { ...services, intercom: undefined },
      wait: 30,
      fetch: (url, init) =>
        url.includes("posthog")
          ? new Promise((_resolve, reject) => {
              init.signal?.addEventListener("abort", () => reject(new Error("aborted")))
            })
          : Promise.resolve(new Response("no", { status: 500 })),
    })
    expect(kinds(read.timeline.entries)).toEqual(stored)
    expect(read.services).toEqual({
      sentry: { state: "unreachable", reason: "down", worked: null },
      posthog: { state: "unreachable", reason: "slow", worked: null },
      intercom: { state: "off", settings: ["INTERCOM_ACCESS_TOKEN"] },
    })
  })
})
