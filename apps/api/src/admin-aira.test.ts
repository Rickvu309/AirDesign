import { randomUUID } from "node:crypto"
import { adminRoutes, mcpRoutes, readAdminAira, type AdminAira } from "@airdesign/catalog"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"
import { DeckListen, openPool, type Mail } from "./index.js"

const hour = 3_600_000
const day = 24 * hour
const cent = 10_000_000
const now = Date.UTC(2026, 10, 11, 12)
const clock = { at: now }
const mails: Mail[] = []
const sonnet = "claude-sonnet-5-6"
const opus = "claude-opus-5-5"
let admin = new Client()
let base = ""
let cookie = ""
let close: () => Promise<void> = async () => undefined

type Turn = {
  readonly email?: string
  readonly at: number
  readonly outcome?: "open" | "settled" | "released" | "dropped"
  readonly charged?: number
  readonly took?: number
  readonly model?: string | null
  readonly ceiling?: number
  readonly request?: string | null
}

async function turn({ email = "bo@example.com", at, outcome = "settled", ...rest }: Turn): Promise<void> {
  const open = outcome === "open"
  const { charged = 0, took = 4_000, model = sonnet, ceiling = 40 * cent, request = "req_1" } = rest
  await admin.query(
    `insert into session.aira_turn (id, email, outcome, input, ceiling, charged, started, ended, model, request)
     values ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9)`,
    [
      randomUUID(),
      email,
      outcome,
      ceiling,
      open ? null : charged,
      new Date(at),
      open ? null : new Date(at + took),
      model,
      request,
    ],
  )
}

async function aira(body: { hideTeam?: boolean; days?: number } = {}): Promise<AdminAira> {
  const reply = await ask(base, "POST", adminRoutes.aira.path, { hideTeam: true, ...body }, cookie)
  const read = readAdminAira(reply.json)
  if (read === undefined) throw new Error(`${String(reply.status)} ${reply.text}`)
  return read
}

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const session = openPool(info.session, "admin-aira-session")
  const deck = openPool(info.deck, "admin-aira-deck")
  const listen = new DeckListen(info.listen)
  const served = await serve({
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    session,
    deck,
    listen,
    now: () => clock.at,
    send: async (mail) => {
      mails.push(mail)
    },
    admin: {
      settings: {
        emails: ["ana@example.com"],
        sentry: undefined,
        posthog: undefined,
        github: undefined,
        intercom: undefined,
        linear: undefined,
      },
      team: ["Team@example.com"],
    },
  })
  base = served.base
  close = async () => {
    await served.close()
    await listen.close()
    await session.end()
    await deck.end()
  }
  cookie = await signInByCode(base, mails, "ana@example.com")
  for (const [email, name] of [
    ["bo@example.com", "Bo"],
    ["cy@example.com", "Cy"],
    ["team@example.com", "Team"],
  ])
    await admin.query("insert into session.account (email, name) values ($1, $2) on conflict do nothing", [email, name])
}, 120_000)

beforeEach(async () => {
  clock.at = now
  await admin.query("delete from session.aira_turn")
})

afterAll(async () => {
  await close()
  await admin.end()
})

describe("the admin's Aira view", () => {
  it.each([7, 30, 90])("adds up to the charges of the same %i days, across a month's edge", async (days) => {
    clock.at = Date.UTC(2026, 10, 3, 12)
    const first = Date.UTC(2026, 10, 3) - (days - 1) * day
    for (const at of [first - 1, first, Date.UTC(2026, 9, 31, 23, 59, 59, 999), Date.UTC(2026, 10, 1), clock.at - 1])
      await turn({ at, charged: 3 * cent + 7 })
    await turn({ at: Date.UTC(2026, 10, 1, 5), charged: 11, model: opus })
    const read = await aira({ days })
    const stored = await admin.query<{ sum: string }>(
      "select sum(charged)::text as sum from session.aira_turn where started >= $1",
      [new Date(first)],
    )
    const sum = Number(stored.rows[0]?.sum)
    expect(read.cost.shown).toBe(sum)
    expect(read.daily.flatMap((each) => each.costs).reduce((total, each) => total + each.cost, 0)).toBe(sum)
    expect(read.models.reduce((total, each) => total + each.cost, 0)).toBe(sum)
    expect(read.costliest.reduce((total, each) => total + each.cost, 0)).toBe(sum)
    expect(read.daily).toHaveLength(days)
    expect([read.from, read.to]).toEqual([new Date(first).toISOString().slice(0, 10), "2026-11-03"])
    expect(read.month).toMatchObject({ month: "2026-11", shown: 2 * (3 * cent + 7) + 11 })
  })

  it("counts a turn still open apart, never as failed, free or finished", async () => {
    await turn({ at: now - hour, charged: 20 * cent })
    await turn({ at: now - hour, outcome: "released" })
    await turn({ at: now - hour, outcome: "released", request: null })
    await turn({ at: now - hour, outcome: "dropped", charged: 5 * cent, took: 900_000 })
    await turn({ at: now - 1_000, outcome: "open", email: "cy@example.com" })
    const read = await aira()
    expect(read.turns).toEqual({ finished: 4, failed: 2, stopped: 1, open: 1 })
    expect(read.people.used).toBe(1)
    expect(read.costliest.map((each) => each.email)).toEqual(["bo@example.com"])
    expect(read.speed).toEqual({ typical: 4_000, slow: 4_000 })
  })

  it("answers typical and slow times from answered turns only, for each model and together", async () => {
    for (let at = 1; at <= 21; at += 1) await turn({ at: now - hour, took: at * 1_000 })
    await turn({ at: now - hour, took: 60_000, model: opus })
    const read = await aira()
    expect(read.models.find((each) => each.model === sonnet)?.speed).toEqual({ typical: 11_000, slow: 20_000 })
    expect(read.models.find((each) => each.model === opus)?.speed).toEqual({ typical: 60_000, slow: 60_000 })
    expect(read.speed?.typical).toBe(11_500)
  })

  it("keeps turns from before the model was stored under no model", async () => {
    await turn({ at: now - hour, charged: 9 * cent, model: null })
    await turn({ at: now - hour, charged: 4 * cent })
    const read = await aira()
    expect(read.models.map((each) => [each.model, each.cost, each.speed?.typical])).toEqual([
      [null, 9 * cent, 4_000],
      [sonnet, 4 * cent, 4_000],
    ])
  })

  it("leaves the team out of every number when asked and always gives its cost beside", async () => {
    await turn({ at: now - hour, charged: 10 * cent })
    await turn({ at: now - hour, charged: 30 * cent, email: "team@example.com", took: 40_000, model: opus })
    const hidden = await aira({ hideTeam: true })
    expect(hidden).toMatchObject({
      cost: { shown: 10 * cent, team: 30 * cent },
      month: { shown: 10 * cent, team: 30 * cent },
      turns: { finished: 1 },
      speed: { typical: 4_000 },
      people: { used: 1 },
      hidden: 1,
    })
    expect(hidden.models.map((each) => each.model)).toEqual([sonnet])
    expect(hidden.costliest.map((each) => each.email)).toEqual(["bo@example.com"])
    const all = await aira({ hideTeam: false })
    expect(all).toMatchObject({
      cost: { shown: 40 * cent, team: 30 * cent },
      month: { shown: 40 * cent, team: 30 * cent },
      turns: { finished: 2 },
      people: { used: 2 },
    })
    expect(all.costliest.map((each) => [each.email, each.name, each.team])).toEqual([
      ["team@example.com", "Team", true],
      ["bo@example.com", "Bo", false],
    ])
  })

  it("counts people whose week left no room for another turn, once each, by Monday weeks", async () => {
    const monday = Date.UTC(2026, 10, 9)
    await turn({ at: monday - hour, charged: 200 * cent })
    await turn({ at: monday + hour, charged: 200 * cent })
    expect((await aira()).people.reachedAllowance).toBe(0)
    await turn({ at: monday + 2 * hour, charged: 160 * cent })
    expect((await aira()).people.reachedAllowance).toBe(0)
    await turn({ at: monday + 3 * hour, charged: 1 * cent })
    await turn({ at: monday + 4 * hour, charged: 1 * cent })
    expect((await aira()).people).toMatchObject({ used: 1, reachedAllowance: 1 })
  })

  it("counts the part of a week before the period, but not a limit reached before it", async () => {
    clock.at = Date.UTC(2026, 10, 18, 12)
    const wednesday = Date.UTC(2026, 10, 12)
    await turn({ at: wednesday - day, charged: 390 * cent, email: "cy@example.com" })
    await turn({ at: wednesday - day, charged: 300 * cent })
    expect((await aira({ days: 7 })).people.reachedAllowance).toBe(0)
    await turn({ at: wednesday + hour, charged: 70 * cent })
    expect((await aira({ days: 7 })).people.reachedAllowance).toBe(1)
  })

  it("carries the month's pace to its end, once three days have passed", async () => {
    await turn({ at: Date.UTC(2026, 10, 2), charged: 105 * cent })
    clock.at = Date.UTC(2026, 10, 3, 23)
    expect((await aira()).month.estimate).toBeNull()
    clock.at = now
    expect((await aira()).month.estimate).toBe(300 * cent)
    expect((await aira({ days: 7 })).month).toMatchObject({ shown: 105 * cent, estimate: 300 * cent })
  })

  it("answers a period with no turns as empty, not as a failure", async () => {
    expect(await aira({ days: 7 })).toMatchObject({
      cost: { shown: 0, team: 0 },
      turns: { finished: 0, failed: 0, stopped: 0, open: 0 },
      speed: null,
      people: { used: 0, reachedAllowance: 0 },
      month: { shown: 0, estimate: 0 },
      models: [],
      costliest: [],
    })
  })

  it("reads 7 days unless asked and refuses a period it does not offer", async () => {
    expect((await aira()).days).toBe(7)
    const reply = await ask(base, "POST", adminRoutes.aira.path, { hideTeam: true, days: 31 }, cookie)
    expect(reply.status).toBe(400)
  })

  it("gives an admin's agent the page's numbers", async () => {
    await turn({ at: now - hour, charged: 10 * cent })
    await turn({ at: now - 20 * day, charged: 30 * cent, email: "team@example.com" })
    const client = new McpClient({ name: "airdesign-test", version: "0.0.0" })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(mcpRoutes.mcp.path, base), { requestInit: { headers: { cookie } } }),
    )
    try {
      const answer = await client.callTool({
        name: "airdesign_execute",
        arguments: { script: `[admin({ view: "aira", days: 30 }), admin({ view: "aira", days: 7, hideTeam: false })]` },
      })
      expect((answer.structuredContent as { result: unknown }).result).toEqual([
        await aira({ days: 30 }),
        await aira({ days: 7, hideTeam: false }),
      ])
    } finally {
      await client.close()
    }
  })
})
