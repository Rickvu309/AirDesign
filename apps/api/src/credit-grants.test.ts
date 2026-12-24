import { randomBytes } from "node:crypto"
import { allowance } from "@airdesign/usage"
import { Client, type Pool } from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import { readCredits, resetCredits } from "./usage/credits.js"
import { addCredits, adminCredits, takeBackCredits } from "./usage/credit-grants.js"

const now = Date.UTC(2026, 10, 11, 12)
const by = "owner@example.com"
let admin = new Client()
let db: Pool

beforeAll(async () => {
  const info = await postgresInfo()
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  db = openPool(info.session, "credit-grants")
})
afterAll(async () => {
  await db.end()
  await admin.end()
})

async function person(cents?: number) {
  const email = `grants${randomBytes(6).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
  if (cents !== undefined)
    await admin.query("insert into session.credits (email, cents) values ($1, $2)", [email, cents])
  return email
}

const add = (email: string, cents: number, once: string, note?: string) =>
  addCredits(db, { email, cents, by, agent: false, once, now, ...(note === undefined ? {} : { note }) })
const takeBack = (email: string, entry: string, once: string) =>
  takeBackCredits(db, { email, entry, by, agent: false, once, now })
const balance = async (email: string) => (await readCredits(db, email)).credits.cents
const firstAdded = async (email: string) =>
  (await adminCredits(db, email)).creditHistory.find((entry) => entry.kind === "added")!.id

describe("an admin adds credits", () => {
  it("adds once for one request, retried or sent twice at once", async () => {
    const email = await person()
    const replies = await Promise.all([add(email, 1_000, "gift"), add(email, 1_000, "gift")])
    expect(replies).toEqual([{ ok: true }, { ok: true }])
    expect(await add(email, 1_000, "gift")).toEqual({ ok: true })
    expect(await balance(email)).toBe(1_000)
    expect(await add(email, 250, "second", "For the beta")).toEqual({ ok: true })
    expect(await balance(email)).toBe(1_250)
  })

  it("adds 1 cent to $100 at a time with a note of at most 140 characters, to a person who exists", async () => {
    const email = await person(300)
    for (const cents of [0, -5, 10_001, 1.5])
      expect(await add(email, cents, `c${String(cents).replace(/\W/g, "")}`)).toEqual({ ok: false, refusal: "cents" })
    expect(await add(email, 100, "long", "n".repeat(141))).toEqual({ ok: false, refusal: "note" })
    expect(await add("nobody@example.com", 100, "nobody")).toEqual({ ok: false, refusal: "person" })
    expect(await balance(email)).toBe(300)
    expect(await add(email, 10_000, "most", "n".repeat(140))).toEqual({ ok: true })
    expect(await add(email, 1, "least")).toEqual({ ok: true })
    expect(await balance(email)).toBe(10_301)
  })
})

describe("an admin takes credits back", () => {
  it("takes back once for one request, retried or sent twice at once", async () => {
    const email = await person()
    await add(email, 800, "gift")
    const entry = await firstAdded(email)
    const replies = await Promise.all([takeBack(email, entry, "undo"), takeBack(email, entry, "undo")])
    expect(replies).toEqual([{ ok: true }, { ok: true }])
    expect(await takeBack(email, entry, "undo")).toEqual({ ok: true })
    expect(await balance(email)).toBe(0)
    expect(await takeBack(email, entry, "again")).toEqual({ ok: false, refusal: "spent" })
  })

  it("takes back only what is left unspent, and never below zero", async () => {
    const email = await person()
    await admin.query("insert into session.aira_ledger (email, monday, spent) values ($1, $2, $3)", [
      email,
      new Date(Date.UTC(2026, 10, 9)),
      allowance,
    ])
    await add(email, 1_000, "ten")
    const entry = await firstAdded(email)
    expect(await resetCredits(db, email, now, "spend")).toMatchObject({ ok: true })
    expect(await balance(email)).toBe(500)
    expect((await adminCredits(db, email)).creditHistory[1]).toMatchObject({ id: entry, left: 500 })
    expect(await takeBack(email, entry, "back")).toEqual({ ok: true })
    expect(await balance(email)).toBe(0)
    expect(await takeBack(email, entry, "more")).toEqual({ ok: false, refusal: "spent" })
  })

  it("takes back what an addition has left after an earlier take back", async () => {
    const email = await person()
    await add(email, 600, "six")
    const entry = await firstAdded(email)
    const set = (cents: number) => admin.query("update session.credits set cents = $2 where email = $1", [email, cents])
    await set(400)
    expect(await takeBack(email, entry, "first")).toEqual({ ok: true })
    expect(await balance(email)).toBe(0)
    await set(2000)
    expect(await takeBack(email, entry, "second")).toEqual({ ok: true })
    expect(await balance(email)).toBe(1800)
    expect(await takeBack(email, entry, "third")).toEqual({ ok: false, refusal: "spent" })
    expect(await balance(email)).toBe(1800)
  })

  it("refuses an entry that is unknown, another person's, or not an addition", async () => {
    const email = await person()
    const other = await person()
    await add(other, 500, "theirs")
    await admin.query("insert into session.credits (email, cents) values ($1, 1000)", [email])
    await admin.query("insert into session.credit_history (email, once, at, cents) values ($1, 'r', now(), -500)", [
      email,
    ])
    const reset = (await adminCredits(db, email)).creditHistory[0]!.id
    for (const entry of ["999999999999", await firstAdded(other), reset, "not-a-number"])
      expect(await takeBack(email, entry, `t${entry.replace(/\W/g, "")}`)).toEqual({ ok: false, refusal: "entry" })
    expect(await balance(email)).toBe(1_000)
    expect(await balance(other)).toBe(500)
  })
})

describe("the history of credits", () => {
  it("shows the person each kind with its note, keeps resets as they were, and never names the admin", async () => {
    const email = await person()
    await admin.query("insert into session.credit_history (email, once, at, cents) values ($1, 'old', $2, -500)", [
      email,
      new Date(now - 1_000),
    ])
    await add(email, 1_000, "gift", "For the beta")
    await add(email, 200, "plain")
    const entry = await firstAdded(email)
    await takeBack(email, entry, "undo")
    const own = await readCredits(db, email)
    expect(own.credits.history.map(({ id: _id, ...rest }) => rest)).toEqual([
      { at: new Date(now).toISOString(), cents: -200, kind: "taken back" },
      { at: new Date(now).toISOString(), cents: 200, kind: "added" },
      { at: new Date(now).toISOString(), cents: 1_000, kind: "added", note: "For the beta" },
      { at: new Date(now - 1_000).toISOString(), cents: -500, kind: "reset" },
    ])
    expect(JSON.stringify(own)).not.toContain(by)
    const seen = await adminCredits(db, email)
    expect(seen.credits).toBe(1_000)
    expect(seen.creditHistory.map(({ id: _id, at: _at, ...rest }) => rest)).toEqual([
      { kind: "taken back", cents: -200, by, entry },
      { kind: "added", cents: 200, by, left: 0 },
      { kind: "added", cents: 1_000, by, note: "For the beta", left: 1_000 },
      { kind: "reset", cents: -500 },
    ])
  })
})
