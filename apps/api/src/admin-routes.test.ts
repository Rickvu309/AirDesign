import { randomUUID } from "node:crypto"
import { adminRoutes, mcpRoutes, readAdminOverview, readAdminPeople, readAdminPerson } from "@airdesign/catalog"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { allowance } from "@airdesign/usage"
import { Client } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { AdminOptions } from "./admin/admin-data.js"
import { connected } from "./testing/filled-account.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const monday = Date.UTC(2026, 10, 9)
const day = 86_400_000
const wednesday = monday + 2 * day + 12 * 3_600_000
const clock = { at: wednesday }
const mails: Mail[] = []
let admin = new Client()
let close: (() => Promise<void>)[] = []
const bases: Record<"open" | "unset" | "empty", string> = { open: "", unset: "", empty: "" }
const cookies: Record<string, string> = {}

const noSources = { sentry: undefined, posthog: undefined, github: undefined, intercom: undefined, linear: undefined }

function settings(emails: readonly string[]): AdminOptions {
  return {
    settings: { emails, ...noSources },
    team: ["team@example.com"],
    userSecret: "test-user-secret-not-real-0123456789abcdef",
  }
}

async function account(email: string, name: string, created: number | "-infinity"): Promise<void> {
  await admin.query(
    `insert into session.account (email, name, created) values ($1, $2, $3)
     on conflict (email) do update set name = excluded.name, created = excluded.created`,
    [email, name, created === "-infinity" ? created : new Date(created)],
  )
}

async function deck(owner: string, name: string, created: number, slides: number, trashed = false): Promise<string> {
  const id = randomUUID()
  await admin.query(
    `insert into deck.doom (id, owner, rev, name, slides, created, edited, trashed)
     values ($1, $2, 1, $3, $4, $5, $5, $6)`,
    [id, owner, name, slides, new Date(created), trashed ? new Date(created) : null],
  )
  return id
}

async function edit(deckId: string, landed: number, author: object): Promise<void> {
  await admin.query(
    `insert into deck.doom_edit (deck, rev, once, edit, landed)
     values ($1, (select coalesce(max(rev), 1) + 1 from deck.doom_edit where deck = $1), $2, $3, $4)`,
    [deckId, randomUUID(), JSON.stringify({ author }), new Date(landed)],
  )
}

async function turn(email: string, started: number, charged: number): Promise<void> {
  await admin.query(
    `insert into session.aira_turn (id, email, outcome, input, ceiling, charged, started, ended)
     values ($1, $2, 'settled', 1, $3, $3, $4, $4)`,
    [randomUUID(), email, charged, new Date(started)],
  )
}

async function grant(email: string, client: string, connected: number, revoked = false): Promise<void> {
  const clientId = randomUUID()
  await admin.query("insert into session.oauth_client (id, name, redirect_uris) values ($1, $2, '{}')", [
    clientId,
    client,
  ])
  await admin.query(
    `insert into session.oauth_grant
       (id, principal, code, generation, revoked, client_id, redirect_uri, challenge, code_hash, code_expires, connected)
     values ($1, $2, 'used', 1, $3, $4, 'https://agent.example/back', 'c', $5, 0, $6)`,
    [randomUUID(), email, revoked, clientId, randomUUID(), new Date(connected)],
  )
}

function post(base: string, route: string, body: unknown, cookie?: string) {
  return ask(base, "POST", route, body, cookie)
}

function shape(reply: { status: number; headers: Record<string, unknown>; text: string }) {
  const { date: _date, ...headers } = reply.headers
  return { status: reply.status, headers, text: reply.text }
}

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  for (const [kind, emails] of [
    ["open", ["ana@example.com"]],
    ["unset", undefined],
    ["empty", []],
  ] as const) {
    const session = openPool(info.session, `admin-${kind}-session`)
    const deckPool = openPool(info.deck, `admin-${kind}-deck`)
    const listen = new DeckListen(info.listen)
    const served = await serve({
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      session,
      deck: deckPool,
      listen,
      now: () => clock.at,
      send: async (mail) => {
        mails.push(mail)
      },
      ...(emails === undefined ? {} : { admin: settings(emails) }),
    })
    bases[kind] = served.base
    close.push(async () => {
      await served.close()
      await listen.close()
      await session.end()
      await deckPool.end()
    })
  }
  for (const email of ["ana@example.com", "bo@example.com"])
    cookies[email] = await signInByCode(bases.open, mails, email)

  await account("ana@example.com", "Ana", monday - 30 * day)
  await account("bo@example.com", "Bo", monday + day)
  await account("cy@example.com", "Cy", "-infinity")
  await account("team@example.com", "Team", monday + day)
  await account("smoke@airdesign.app", "Smoke", monday - 60 * day)

  const boDeck = await deck("bo@example.com", "Secret launch plan", monday + day, 4)
  await deck("bo@example.com", "Old idea", monday - 10 * day, 2, true)
  const cyDeck = await deck("cy@example.com", "Board update", monday - 20 * day, 7)
  const teamDeck = await deck("team@example.com", "Team deck", monday + day, 3)
  await edit(boDeck, monday + day + 3_600_000, { kind: "person", id: "bo@example.com" })
  await edit(boDeck, monday + day + 7_200_000, { kind: "agent", id: "k1", run: "r1", name: "Claude" })
  await edit(boDeck, monday + day + 7_300_000, { kind: "agent", id: "k1", run: "r1", name: "Claude" })
  await edit(cyDeck, monday - 8 * day, { kind: "person", id: "cy@example.com" })
  await edit(teamDeck, monday + 1_000, { kind: "person", id: "team@example.com" })
  await edit(teamDeck, monday - 1_000, { kind: "person", id: "team@example.com" })

  await turn("bo@example.com", monday + day, 250_000_000)
  await turn("bo@example.com", Date.UTC(2026, 9, 31, 23, 59), 1_000_000_000)
  await turn("team@example.com", monday + day, 50_000_000)
  await grant("bo@example.com", "Claude", monday + day)
  await grant("cy@example.com", "Claude", monday - 20 * day)
  await grant("cy@example.com", "Cursor", monday - 20 * day)
  await grant("ana@example.com", "Codex", monday - 20 * day, true)
  await grant("team@example.com", "Codex", monday - 20 * day)
  await admin.query("insert into session.credits (email, cents) values ('bo@example.com', 300)")
  await admin.query("insert into session.aira_ledger (email, spent, monday) values ('bo@example.com', 250000000, $1)", [
    new Date(monday),
  ])
  await admin.query(
    `insert into session.feedback (email, text, sender, app_commit, at, linear_issue)
     values ('bo@example.com', 'The chart is wrong on slide two', 'person', 'test', $1, $2),
            ('team@example.com', 'Team note', 'person', 'test', $1, null)`,
    [new Date(monday + day), "8f1c2a8e-5b8c-4b51-a4e1-2f1d0e9b7c11"],
  )
}, 120_000)

afterAll(async () => {
  for (const each of close) await each()
  close = []
  await admin.end()
})

function bodyFor(path: string) {
  if (path === adminRoutes.health.path) return {}
  return path === adminRoutes.person.path ? { hideTeam: false, email: "bo@example.com" } : { hideTeam: false }
}

describe("the admin gate", () => {
  const unknown = "/admin/data/nothing-here"

  it("answers everyone who is not an admin exactly what an unknown address answers", async () => {
    for (const route of Object.values(adminRoutes)) {
      const body = bodyFor(route.path)
      const cases = [
        [bases.unset, cookies["ana@example.com"]],
        [bases.empty, cookies["ana@example.com"]],
        [bases.open, cookies["bo@example.com"]],
        [bases.open, undefined],
        [bases.open, "session=not-a-real-token"],
      ] as const
      for (const [base, cookie] of cases) {
        const answered = shape(await post(base, route.path, body, cookie))
        const missing = shape(await post(base, unknown, body, cookie))
        expect(answered).toEqual(missing)
        expect(answered.status).toBe(404)
      }
    }
  })

  it("answers a bearer token the same as an unknown address", async () => {
    const answered = await ask(
      bases.open,
      "POST",
      adminRoutes.overview.path,
      { hideTeam: false },
      cookies["ana@example.com"],
      {
        authorization: "Bearer not-real",
      },
    )
    const missing = await ask(bases.open, "POST", unknown, { hideTeam: false }, cookies["ana@example.com"], {
      authorization: "Bearer not-real",
    })
    expect(shape(answered)).toEqual(shape(missing))
  })

  it("opens each view to an admin, unstored", async () => {
    for (const route of Object.values(adminRoutes)) {
      const body = bodyFor(route.path)
      const reply = await post(bases.open, route.path, body, cookies["ana@example.com"])
      expect(reply.status).toBe(200)
      expect(reply.headers["cache-control"]).toBe("no-store")
    }
  })

  it("refuses a malformed ask to an admin", async () => {
    const reply = await post(bases.open, adminRoutes.overview.path, { hideTeam: "yes" }, cookies["ana@example.com"])
    expect(reply.status).toBe(400)
  })
})

describe("the admin views", () => {
  async function overview(hideTeam: boolean) {
    const reply = await post(bases.open, adminRoutes.overview.path, { hideTeam }, cookies["ana@example.com"])
    const read = readAdminOverview(reply.json)
    expect(read).toBeDefined()
    return read
  }

  it("counts this week from Monday 00:00 UTC and this month from the 1st, team included", async () => {
    expect(await overview(false)).toMatchObject({
      at: new Date(wednesday).toISOString(),
      people: 5,
      newPeople: 2,
      active: 2,
      decks: 3,
      newDecks: 2,
      connected: 3,
      agents: ["Claude", "Codex", "Cursor"],
      airaCost: { month: "2026-11", people: 250_000_000, all: 300_000_000 },
      funnel: { signedUp: 5, madeDeck: 3, usedAira: 2, connected: 3 },
      hidden: 2,
    })
  })

  it("draws six weeks of active people, oldest first, the current one partial", async () => {
    const read = await overview(false)
    expect(read?.weeks.map((each) => each.monday)).toEqual([
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
    ])
    expect(read?.weeks.map((each) => each.people)).toEqual([0, 0, 0, 1, 1, 2])
    expect(read?.weeks.map((each) => each.partial)).toEqual([false, false, false, false, false, true])
  })

  it("removes team accounts from every number and list when asked", async () => {
    expect(await overview(true)).toMatchObject({
      people: 3,
      newPeople: 1,
      active: 1,
      decks: 2,
      newDecks: 1,
      connected: 2,
      agents: ["Claude", "Cursor"],
      airaCost: { people: 250_000_000, all: 300_000_000 },
      funnel: { signedUp: 3, madeDeck: 2, usedAira: 1, connected: 2 },
      hidden: 2,
      feedback: [{ email: "bo@example.com", words: "The chart is wrong on slide two", from: "person", issue: null }],
    })
  })

  it("lists people newest activity first with counts only", async () => {
    const reply = await post(bases.open, adminRoutes.people.path, { hideTeam: true }, cookies["ana@example.com"])
    const read = readAdminPeople(reply.json)
    expect(read?.hidden).toBe(2)
    expect(read?.people.map((each) => each.email)).toEqual(["bo@example.com", "cy@example.com", "ana@example.com"])
    expect(read?.people[0]).toEqual({
      email: "bo@example.com",
      name: "Bo",
      stage: "new",
      signedUp: new Date(monday + day).toISOString(),
      lastActive: new Date(monday + day).toISOString(),
      activeDays: 2,
      decks: 1,
      slides: 4,
      airaTurns: 2,
      airaCost: 1_250_000_000,
      agents: ["Claude"],
      team: false,
    })
    expect(read?.people[1]).toMatchObject({ email: "cy@example.com", signedUp: null })
    const all = readAdminPeople(
      (await post(bases.open, adminRoutes.people.path, { hideTeam: false }, cookies["ana@example.com"])).json,
    )
    expect(
      all?.people
        .filter((each) => each.team)
        .map((each) => each.email)
        .sort(),
    ).toEqual(["smoke@airdesign.app", "team@example.com"])
  })

  it("shows one person's week, credits, agents and daily activity, with their feedback and never their decks", async () => {
    const reply = await post(
      bases.open,
      adminRoutes.person.path,
      { hideTeam: false, email: "Bo@Example.com" },
      cookies["ana@example.com"],
    )
    const read = readAdminPerson(reply.json)
    expect(read).toMatchObject({
      person: { email: "bo@example.com", decks: 1 },
      credits: 300,
      week: { spent: 250_000_000, allowed: allowance },
      agents: [{ name: "Claude", connected: new Date(monday + day).toISOString() }],
      feedback: [{ email: "bo@example.com", words: "The chart is wrong on slide two", from: "person" }],
    })
    expect(read?.activity).toEqual(
      expect.arrayContaining([
        { day: "2026-11-10", kind: "aira", count: 1, cost: 250_000_000 },
        { day: "2026-11-10", kind: "edits", count: 1 },
        { day: "2026-11-10", kind: "agent", count: 1, agent: "Claude" },
        { day: "2026-11-10", kind: "connected", count: 1, agent: "Claude" },
        { day: "2026-11-10", kind: "decks", count: 1 },
      ]),
    )
    for (const name of ["Secret launch plan", "Old idea"]) expect(reply.text).not.toContain(name)
  })

  it("answers a past week's spend as nothing spent", async () => {
    clock.at = wednesday + 7 * day
    try {
      const reply = await post(
        bases.open,
        adminRoutes.person.path,
        { hideTeam: false, email: "bo@example.com" },
        cookies["ana@example.com"],
      )
      expect(readAdminPerson(reply.json)?.week.spent).toBe(0)
    } finally {
      clock.at = wednesday
    }
  })

  it("answers an unknown person exactly as an unknown address", async () => {
    const answered = await post(
      bases.open,
      adminRoutes.person.path,
      { hideTeam: false, email: "nobody@example.com" },
      cookies["ana@example.com"],
    )
    const missing = await post(bases.open, "/admin/data/nothing-here", { hideTeam: false }, cookies["ana@example.com"])
    expect(shape(answered)).toEqual(shape(missing))
  })
})

type Caller = "aira" | "grant"

async function agentOf(base: string, cookie: string, caller: Caller) {
  const headers =
    caller === "aira"
      ? { cookie }
      : { authorization: `Bearer ${(await connected({ base, mails, store: undefined as never }, cookie)).access}` }
  const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), { requestInit: { headers } }),
  )
  close.unshift(() => client.close())
  return async (name: string, args: unknown) =>
    (await client.callTool({ name: `airdesign_${name}`, arguments: args as Record<string, unknown> }))
      .structuredContent as Record<string, unknown>
}

const renamed = (answer: unknown) => JSON.parse(JSON.stringify(answer).replaceAll("nimda", "admin")) as unknown

describe.each(["aira", "grant"] as const)("an agent over %s", (caller) => {
  it("reads what an admin's page reads, from the same server code", async () => {
    const call = await agentOf(bases.open, cookies["ana@example.com"]!, caller)
    const answer = await call("execute", {
      script: `[admin({ view: "overview" }), admin({ view: "people", hideTeam: false }), admin({ view: "person", email: "Bo@Example.com" })]`,
    })
    const page = [
      (await post(bases.open, adminRoutes.overview.path, { hideTeam: true }, cookies["ana@example.com"])).json,
      (await post(bases.open, adminRoutes.people.path, { hideTeam: false }, cookies["ana@example.com"])).json,
      (
        await post(
          bases.open,
          adminRoutes.person.path,
          { hideTeam: true, email: "bo@example.com" },
          cookies["ana@example.com"],
        )
      ).json,
    ]
    const counted = (page as Record<string, unknown>[]).map(({ feedback: _feedback, ...counts }) => counts)
    expect(answer.result).toMatchObject(counted)
    expect(readAdminOverview(page[0])).toBeDefined()
    const nobody = await call("execute", { script: `admin({ view: "person", email: "nobody@example.com" })` })
    expect(nobody).toMatchObject({ ok: false, refusal: "field", field: "email" })
    expect(String((await call("get_app_state", {})).note)).toContain("`admin` skill")
    expect(await call("read_skill", { name: "admin" })).toMatchObject({ ok: true, name: "admin" })
  })

  it("gives a non-admin's agent, and every agent where no admin is set, what a missing function gives", async () => {
    const cases = [
      [bases.open, cookies["bo@example.com"]!],
      [bases.unset, cookies["ana@example.com"]!],
      [bases.empty, cookies["ana@example.com"]!],
    ] as const
    for (const [base, cookie] of cases) {
      const call = await agentOf(base, cookie, caller)
      for (const script of ['admin({ view: "overview" })', "typeof admin"])
        expect(await call("execute", { script })).toEqual(
          renamed(await call("execute", { script: script.replace("admin", "nimda") })),
        )
      expect(await call("read_skill", { name: "admin" })).toEqual(renamed(await call("read_skill", { name: "nimda" })))
      expect((await call("get_app_state", {})).note).toBe("No deck is open in an AirDesign tab.")
    }
  })
})
