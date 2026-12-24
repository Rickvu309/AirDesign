import { randomUUID } from "node:crypto"
import { allowance } from "@airdesign/usage"
import { Pool } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { adminOverview, openAdminDesk } from "./admin/admin-data.js"

const day = 86_400_000
const monday = Date.UTC(2026, 10, 9)
const now = monday + 2.5 * day
let db: Pool

async function account(name: string, created: Date | "-infinity"): Promise<string> {
  const email = `${name.toLowerCase()}@example.com`
  await db.query("insert into session.account (email, name, created) values ($1, $2, $3)", [email, name, created])
  return email
}

async function turn(email: string, started: number, outcome: string, request: string | null = "req"): Promise<void> {
  await db.query(
    `insert into session.aira_turn (id, email, outcome, input, ceiling, charged, started, ended, request)
     values ($1, $2, $3, 1, 0, 0, $4, $4, $5)`,
    [randomUUID(), email, outcome, new Date(started), request],
  )
}

async function feedback(email: string, text: string): Promise<void> {
  await db.query(
    "insert into session.feedback (email, text, sender, app_commit, at) values ($1, $2, 'agent', 'test', $3)",
    [email, text, new Date(monday)],
  )
}

beforeAll(async () => {
  db = new Pool({ connectionString: (await postgresInfo()).admin })
  const old = new Date(monday - 30 * day)
  await feedback(await account("Bo", old), "The chart is wrong")
  await feedback(await account("Team", old), "Team note")
  const fay = await account("Fay", old)
  await turn(fay, monday, "released")
  await turn(fay, now - 7 * day, "released")
  await turn(fay, now - 7 * day - 1, "released")
  await turn(await account("Stopped", old), monday, "released", null)
  await turn(await account("Jon", old), monday, "dropped")
  await account("Lou", "-infinity")
  await db.query("insert into session.aira_ledger (email, spent, monday) values ($1, $2, $3), ($4, $2, $5)", [
    await account("Gus", old),
    allowance,
    new Date(monday),
    await account("Kit", old),
    new Date(monday - 7 * day),
  ])
  await account("Hal", new Date(monday - 3 * day))
  const ida = await account("Ida", new Date(monday - 50 * day))
  const deck = randomUUID()
  await db.query(
    `insert into deck.doom (id, owner, rev, name, slides, created, edited) values ($1, $2, 1, 'Quiet deck', 1, $3, $3)`,
    [deck, ida, new Date(monday - 20 * day)],
  )
  for (const [rev, back] of [20, 57].entries())
    await db.query("insert into deck.doom_edit (deck, rev, once, edit, landed) values ($1, $2, $3, $4, $5)", [
      deck,
      rev + 2,
      randomUUID(),
      JSON.stringify({ author: { kind: "person", id: ida } }),
      new Date(monday - back * day),
    ])
  await turn(ida, monday - 30 * day, "settled")
  const pat = await account("Pat", new Date(monday - 3 * day))
  await db.query(
    `insert into deck.doom (id, owner, rev, name, slides, created, edited, trashed)
     values ($1, $2, 1, 'Binned deck', 1, $3, $3, $3)`,
    [randomUUID(), pat, new Date(monday - 2 * day)],
  )
  const ned = await account("Ned", old)
  await db.query("insert into session.aira_ledger (email, spent, monday) values ($1, $2, $3)", [
    ned,
    allowance,
    new Date(monday),
  ])
  await db.query("insert into session.credits (email, cents) values ($1, 500)", [ned])
}, 120_000)

afterAll(() => db.end())

async function needs(hideTeam: boolean) {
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
      fetch: () => Promise.reject(new Error("No outside service may be asked")),
    },
    () => now,
    [],
  )
  const read = await adminOverview({ session: db, deck: db, desk }, "ana@example.com", { hideTeam, days: 7 })
  if (read === "not-found") throw new Error("The admin was refused")
  return read.needsYou
}

it("lists who needs a hand with every outside service off", async () => {
  const read = await needs(true)
  expect(read.total).toBe(5)
  expect(read.people).toMatchObject([
    { email: "bo@example.com", needs: [{ kind: "feedback", words: "The chart is wrong", from: "agent", count: 1 }] },
    { email: "fay@example.com", needs: [{ kind: "aira-failed", count: 2 }] },
    { email: "gus@example.com", needs: [{ kind: "allowance", spent: allowance, allowed: allowance, credits: 0 }] },
    { email: "hal@example.com", needs: [{ kind: "never-started" }] },
    { email: "ida@example.com", needs: [{ kind: "quiet", days: 3 }] },
  ])
})

it("lists the team only when it is not hidden", async () => {
  const emails = async (hideTeam: boolean) => (await needs(hideTeam)).people.map((each) => each.email)
  expect(await emails(true)).not.toContain("team@example.com")
  expect((await emails(false)).slice(0, 2)).toEqual(["bo@example.com", "team@example.com"])
})
