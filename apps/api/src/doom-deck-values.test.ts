import { randomBytes } from "node:crypto"
import * as doom from "@airdesign/doom"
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

it("opens a deck holding its own values, and lands an edit beside them", async () => {
  const deck = await deckHolding({ "radius.card": 14, "gap.group": 32 })
  const answer = await openDoom(pool, { deck }, email)
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  const fold = doom.readFold(JSON.parse(JSON.stringify(answer.fold)))
  expect(doom.propOf(doom.deckNode(fold!), "values")).toEqual({ "radius.card": 14, "gap.group": 32 })
  const renamed = await editDoom(
    pool,
    { deck, edit: { once: "rename", author: person, writes: [{ node: startIds.deck, prop: "name", value: "Brand" }] } },
    byPerson(email),
  )
  expect(renamed).toMatchObject({ ok: true })
})

it("lands value cells on the tab's edit route for an editor, refuses a whole map and a bad value, and stores only what landed", async () => {
  const deck = await deckHolding({ "radius.card": 14 })
  const edit = (once: string, writes: readonly object[], by = email) =>
    editDoom(pool, { deck, edit: { once, author: person, writes } }, byPerson(by))
  for (const [once, write] of [
    ["whole", { node: startIds.deck, prop: "values", value: { "radius.card": 12 } }],
    ["negative", { node: startIds.deck, prop: "values.radius.card", value: -5 }],
    ["no-width", { node: startIds.deck, prop: "values.layout.region.body.w", value: 0 }],
    ["theme", { node: startIds.deck, prop: "values.color.palette.accent1", value: "accent1" }],
  ] as const)
    expect(await edit(once, [write]), once).toMatchObject({ ok: false, refused: "shape" })
  expect(await edit("set", [{ node: startIds.deck, prop: "values.gap.group", value: 32 }])).toMatchObject({ ok: true })
  expect(await edit("clear", [{ node: startIds.deck, prop: "values.radius.card", value: null }])).toMatchObject({
    ok: true,
  })
  const opened = await openDoom(pool, { deck }, email)
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  expect(doom.deckOf(doom.readFold(JSON.parse(JSON.stringify(opened.fold)))!).values).toEqual({ "gap.group": 32 })
})

it("leaves a deck whose stored map breaks the reader unread by the tab, and refuses an edit to it", async () => {
  const deck = await deckHolding({ "radius.card": -5 })
  const answer = await openDoom(pool, { deck }, email)
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  expect(doom.readFold(JSON.parse(JSON.stringify(answer.fold)))).toBeUndefined()
  const edited = await editDoom(
    pool,
    { deck, edit: { once: "rename", author: person, writes: [{ node: startIds.deck, prop: "name", value: "Brand" }] } },
    byPerson(email),
  )
  expect(edited).toMatchObject({ ok: false, refusal: "payload" })
})
