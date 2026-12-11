import { randomBytes } from "node:crypto"
import type { Pool } from "pg"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"

let admin = new Client()
let pool: Pool
let email = ""

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "doom-deck-open-onces")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  email = `onces${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

async function deckWithEdits(count: number) {
  const deck = `onces${randomBytes(6).toString("hex")}` as never
  await createDoom(pool, { deck }, email)
  const revs = new Map<string, number>()
  for (let at = 1; at <= count; at += 1) {
    const once = `name-${String(at)}`
    const writes = [{ node: startIds.deck, prop: "name", value: `Deck ${String(at)}` }]
    const landed = await editDoom(
      pool,
      { deck, edit: { once, author: { kind: "person", id: "tab" }, writes } },
      byPerson(email),
    )
    if (!landed.ok) throw new Error(JSON.stringify(landed))
    revs.set(once, landed.rev)
  }
  return { deck, revs }
}

async function oncesOpened(parsed: Parameters<typeof openDoom>[1]) {
  const opened = await openDoom(pool, parsed, email)
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  return (opened.fold as { readonly onces: Readonly<Record<string, number>> }).onces
}

it("opens a deck with many past edits without their onces, and names the asked onces that landed", async () => {
  const { deck, revs } = await deckWithEdits(40)

  expect(await oncesOpened({ deck, onces: [] })).toEqual({})
  expect(await oncesOpened({ deck, onces: ["name-3", "never-sent"] })).toEqual({ "name-3": revs.get("name-3") })
  expect(await oncesOpened({ deck, onces: [], after: revs.get("name-38")! })).toEqual({
    "name-39": revs.get("name-39"),
    "name-40": revs.get("name-40"),
  })
})

it("still sends every once to a client that asks for none by name", async () => {
  const { deck } = await deckWithEdits(3)

  expect(Object.keys(await oncesOpened({ deck })).sort()).toEqual(["name-1", "name-2", "name-3", "start"].sort())
})
