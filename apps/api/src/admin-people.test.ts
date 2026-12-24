import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { adminOverview, adminPeople, adminPerson, openAdminDesk } from "./admin/admin-data.js"

const day = 86_400_000
const today = Date.UTC(2026, 10, 11)
const now = today + 12 * 3_600_000
let db: Pool

async function account(name: string, daysAgo: number): Promise<string> {
  const email = `${name.toLowerCase()}@example.com`
  await db.query("insert into session.account (email, name, created) values ($1, $2, $3)", [
    email,
    name,
    new Date(now - daysAgo * day),
  ])
  return email
}

async function deck(owner: string, edited: readonly number[], trashed = false): Promise<void> {
  const id = randomUUID()
  const last = new Date(Math.max(...edited))
  await db.query(
    `insert into deck.doom (id, owner, rev, name, slides, created, edited, trashed)
     values ($1, $2, 1, 'Plan', 1, $3, $3, $4)`,
    [id, owner, last, trashed ? last : null],
  )
  for (const [at, landed] of edited.entries())
    await db.query("insert into deck.doom_edit (deck, rev, once, edit, landed) values ($1, $2, $3, $4, $5)", [
      id,
      at + 2,
      randomUUID(),
      JSON.stringify({ author: { kind: "person", id: owner } }),
      new Date(landed),
    ])
}

async function turn(email: string, started: number): Promise<void> {
  await db.query(
    `insert into session.aira_turn (id, email, outcome, input, ceiling, charged, started, ended)
     values ($1, $2, 'settled', 1, 0, 0, $3, $3)`,
    [randomUUID(), email, new Date(started)],
  )
}

const firstDay = today - 29 * day

beforeAll(async () => {
  db = new Pool({ connectionString: (await postgresInfo()).admin })
  const ana = await account("Ana", 90)
  await deck(ana, [now, now - 60_000, now - 3 * day, firstDay, firstDay - 1])
  await turn(ana, now - 3 * day)
  await turn(ana, now - 5 * day)
  await deck(await account("Bo", 90), [now - 20 * day])
  await deck(await account("Cy", 2), [now - day], true)
  await account("Di", 40)
  await account("Eli", 0)
  const flo = await account("Flo", 60)
  for (const ago of [20, 22, 24]) await turn(flo, now - ago * day)
}, 120_000)

afterAll(() => db.end())

function deps() {
  const none = { sentry: undefined, posthog: undefined, github: undefined, intercom: undefined, linear: undefined }
  const desk = openAdminDesk(
    {
      settings: { emails: ["ana@example.com"], ...none },
      team: [],
      fetch: () => Promise.reject(new Error("No outside service may be asked")),
    },
    () => now,
    [],
  )
  return { session: db, deck: db, desk }
}

it("gives each person their stage and the days they were active in the last 30, today included", async () => {
  const read = await adminPeople(deps(), "ana@example.com", { hideTeam: true })
  if (read === "not-found") throw new Error("The admin was refused")
  expect(Object.fromEntries(read.people.map((each) => [each.name, [each.stage, each.activeDays]]))).toEqual({
    Ana: ["active", 4],
    Bo: ["quiet", 1],
    Cy: ["new", 1],
    Di: ["never-started", 0],
    Eli: ["new", 0],
    Flo: ["quiet", 3],
  })
})

it("agrees with Needs you about someone whose decks are gone but who worked with Aira", async () => {
  const read = await adminOverview(deps(), "ana@example.com", { hideTeam: true, days: 7 })
  if (read === "not-found") throw new Error("The admin was refused")
  const flo = read.needsYou.people.find((each) => each.email === "flo@example.com")
  expect(flo?.needs.map((need) => need.kind)).toEqual(["quiet"])
})

it("says the same about someone on their own page", async () => {
  const read = await adminPerson(deps(), "ana@example.com", { hideTeam: true, email: "ana@example.com" })
  expect(read).toMatchObject({ person: { stage: "active", activeDays: 4 } })
})
