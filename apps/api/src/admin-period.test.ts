import { randomUUID } from "node:crypto"
import { readAdminOverview, type AdminPeriod } from "@airdesign/catalog"
import { Pool } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { adminOverview, openAdminDesk } from "./admin/admin-data.js"
import { postgresInfo } from "./testing/harness.js"

const day = 86_400_000
const now = Date.UTC(2026, 10, 11, 12)
const ago = (days: number) => new Date(now - days * day)
let db: Pool

async function joined(name: string, created: Date | "-infinity"): Promise<string> {
  const email = `${name.toLowerCase()}@example.com`
  await db.query("insert into session.account (email, name, created) values ($1, $2, $3)", [email, name, created])
  return email
}

async function deck(owner: string, created: Date, edits: readonly Date[] = [], trashed = false): Promise<void> {
  const id = randomUUID()
  await db.query(
    `insert into deck.doom (id, owner, rev, name, slides, created, edited, trashed)
     values ($1, $2, 1, 'Private words', 1, $3, $3, $4)`,
    [id, owner, created, trashed ? created : null],
  )
  for (const [at, landed] of edits.entries())
    await db.query("insert into deck.doom_edit (deck, rev, once, edit, landed) values ($1, $2, $3, $4, $5)", [
      id,
      at + 2,
      randomUUID(),
      JSON.stringify({ author: { kind: "person", id: owner } }),
      landed,
    ])
}

async function turn(email: string, started: Date, charged: number): Promise<void> {
  await db.query(
    `insert into session.aira_turn (id, email, outcome, input, ceiling, charged, started, ended)
     values ($1, $2, 'settled', 1, $3, $3, $4, $4)`,
    [randomUUID(), email, charged, started],
  )
}

async function grant(email: string, connected: Date, revoked = false): Promise<void> {
  const client = randomUUID()
  await db.query("insert into session.oauth_client (id, name, redirect_uris) values ($1, 'Claude', '{}')", [client])
  await db.query(
    `insert into session.oauth_grant
       (id, principal, code, generation, revoked, client_id, redirect_uri, challenge, code_hash, code_expires, connected)
     values ($1, $2, 'used', 1, $3, $4, 'https://agent.example/back', 'c', $5, 0, $6)`,
    [randomUUID(), email, revoked, client, randomUUID(), connected],
  )
}

beforeAll(async () => {
  db = new Pool({ connectionString: (await postgresInfo()).admin })
  const cy = await joined("Cy", "-infinity")
  const ana = await joined("Ana", ago(20))
  const bo = await joined("Bo", ago(10))
  const di = await joined("Di", ago(2))
  await joined("Ed", ago(1))
  const team = await joined("Team", ago(1))
  await deck(cy, ago(25), [ago(15)])
  await deck(ana, ago(9), [ago(9), ago(8), ago(3), ago(2)])
  await deck(bo, ago(9), [ago(6.9), new Date(ago(7).getTime() + 3_600_000)], true)
  await deck(di, ago(2), [ago(2), ago(0.1)])
  await deck(team, ago(1), [ago(1)])
  await turn(cy, ago(18), 1_000)
  await turn(ana, ago(8), 400)
  await turn(ana, new Date(ago(7).getTime() + 1), 9_000)
  await turn(di, ago(1), 300)
  await turn(team, ago(1), 70)
  await grant(cy, ago(18))
  await grant(cy, ago(1))
  await grant(di, ago(1), true)
}, 120_000)

afterAll(() => db.end())

async function overview(days: AdminPeriod, hideTeam = true) {
  const desk = openAdminDesk(
    {
      settings: {
        emails: ["ana@example.com"],
        sentry: undefined,
        posthog: undefined,
        github: undefined,
        intercom: undefined,
        linear: undefined,
      },
      team: ["team@example.com"],
    },
    () => now,
    [],
  )
  const read = await adminOverview({ session: db, deck: db, desk }, "ana@example.com", { hideTeam, days })
  if (read === "not-found") throw new Error("The admin was refused")
  expect(readAdminOverview(JSON.parse(JSON.stringify(read)))).toEqual(read)
  return read
}

it("compares seven days with the seven before, up to the same time of day", async () => {
  const { figures, airaCostWithTeam, period } = await overview(7)
  expect(period).toEqual({
    days: 7,
    from: "2026-11-05T00:00:00.000Z",
    before: { from: "2026-10-29T00:00:00.000Z", to: "2026-11-04T12:00:00.000Z" },
  })
  expect(figures).toMatchObject({
    signedUp: { value: 2, before: 1, people: 1 },
    active: { value: 2, before: 1, people: 1, line: [0, 0, 0, 1, 2, 0, 1] },
    madeDecks: { value: 1, before: 2, people: 1 },
    connected: { value: 1, before: 0, people: 0 },
    airaCost: { value: 300, before: 400, people: 1 },
  })
  expect(airaCostWithTeam).toBe(370)
})

it("counts the team only when it is not hidden", async () => {
  const { figures, bars } = await overview(7, false)
  expect(figures).toMatchObject({ signedUp: { value: 3 }, active: { value: 3 }, airaCost: { value: 370 } })
  expect(bars.at(-2)).toMatchObject({ people: 1, who: [{ email: "team@example.com", name: "Team" }] })
})

it("names who edited a deck in each bar, today still open", async () => {
  const { bars } = await overview(7)
  expect(bars.map((bar) => [bar.from, bar.partial, bar.who.map((each) => each.name)])).toEqual([
    ["2026-11-05", false, []],
    ["2026-11-06", false, []],
    ["2026-11-07", false, []],
    ["2026-11-08", false, ["Ana"]],
    ["2026-11-09", false, ["Ana", "Di"]],
    ["2026-11-10", false, []],
    ["2026-11-11", true, ["Di"]],
  ])
})

it("follows only the people who signed up in the period through the funnel", async () => {
  expect((await overview(7)).funnel).toEqual({ signedUp: 2, madeDeck: 1, usedAira: 1, connected: 1, undated: 0 })
})

it("has nothing to compare with when the period before starts ahead of the first record", async () => {
  const { figures, funnel, bars } = await overview(30)
  expect(Object.values(figures).map((figure) => figure.before)).toEqual([null, null, null, null, null])
  expect(figures).toMatchObject({ signedUp: { value: 4 }, active: { value: 4 }, connected: { value: 2 } })
  expect(funnel).toEqual({ signedUp: 4, madeDeck: 3, usedAira: 2, connected: 1, undated: 1 })
  expect(bars).toHaveLength(30)
})

it("follows people from the week they signed up, whatever the period, and counts who has no date", async () => {
  const { returning } = await overview(7)
  expect((await overview(90)).returning).toEqual(returning)
  expect(returning.weeks.map(({ from, people, back }) => ({ from, people, back }))).toEqual([
    { from: "2026-11-09", people: 2, back: [1] },
    { from: "2026-10-26", people: 1, back: [0, 1, 0] },
    { from: "2026-10-19", people: 1, back: [0, 0, 1, 1] },
  ])
  expect(returning).toMatchObject({ earlier: 0, undated: 1 })
  expect((await overview(7, false)).returning.weeks[0]).toMatchObject({ people: 3, back: [2] })
})
