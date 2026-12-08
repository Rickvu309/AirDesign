import { randomBytes } from "node:crypto"
import * as doom from "@airdesign/doom"
import type { Pool } from "pg"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"

let admin = new Client()
let pool: Pool
let email = ""

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "doom-deck-values")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  email = `values${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

const person = { kind: "person", id: "tab" } as const

async function deckHolding(values: object) {
  const deck = `values${randomBytes(6).toString("hex")}` as never
  await createDoom(pool, { deck }, email)
  await admin.query(
    `update deck.doom_node set node = node || jsonb_build_object('values', $3::jsonb)
     where deck = $1 and id = $2`,
    [deck, startIds.deck, JSON.stringify(values)],
  )
  return deck
}

const stored = async (deck: never) =>
  (await admin.query("select id, node, revs from deck.doom_node where deck = $1 order by id", [deck])).rows

it("opens a deck holding its own values, and lands an edit beside them", async () => {
  const deck = await deckHolding({ "radius.card": 14, "gap.group": 32 })
  const answer = await openDoom(pool, { deck }, email)
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  const fold = doom.readFold(JSON.parse(JSON.stringify(answer.fold)))
  expect(doom.propOf(doom.deckNode(fold!), "values")).toEqual({ "radius.card": 14, "gap.group": 32 })
  const renamed = await editDoom(
    pool,
    { deck, edit: { once: "rename", author: person, writes: [{ node: startIds.deck, prop: "name", value: "Brand" }] } },
    email,
  )
  expect(renamed).toMatchObject({ ok: true })
})

it("refuses a value cell and a whole map on the tab's edit route, and leaves the stored deck as it was", async () => {
  const deck = await deckHolding({ "radius.card": 14 })
  const before = await stored(deck)
  for (const write of [
    { node: startIds.deck, prop: "values.radius.card", value: 12 },
    { node: startIds.deck, prop: "values.gap.group", value: 32 },
    { node: startIds.deck, prop: "values.radius.card", value: null },
    { node: startIds.deck, prop: "values", value: { "radius.card": 12 } },
  ]) {
    const refused = await editDoom(
      pool,
      { deck, edit: { once: `own-${write.prop}`, author: person, writes: [write] } },
      email,
    )
    expect(refused, write.prop).toMatchObject({ ok: false, refused: "shape" })
  }
  expect(await stored(deck)).toEqual(before)
})

it("leaves a deck whose stored map breaks the reader unread by the tab, and refuses an edit to it", async () => {
  const deck = await deckHolding({ "radius.card": -5 })
  const answer = await openDoom(pool, { deck }, email)
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  expect(doom.readFold(JSON.parse(JSON.stringify(answer.fold)))).toBeUndefined()
  const edited = await editDoom(
    pool,
    { deck, edit: { once: "rename", author: person, writes: [{ node: startIds.deck, prop: "name", value: "Brand" }] } },
    email,
  )
  expect(edited).toMatchObject({ ok: false, refusal: "payload" })
})
