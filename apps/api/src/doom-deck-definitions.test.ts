import { randomBytes } from "node:crypto"
import * as doom from "@airdesign/doom"
import type { Pool } from "pg"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import { createDoom, editDoom, openDoom, removeDeletedLayers } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { startIds } from "./doom/doom-start.js"

let admin = new Client()
let pool: Pool
let email = ""

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "doom-deck-definitions")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  email = `defs${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

const person = { kind: "person", id: "tab" } as const
const box = { x: 0, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false }
const card = (v: number, root: unknown = { type: "frame", name: "Card" }) => ({
  definition: "deck/card",
  kind: "block",
  v,
  props: { title: { type: "text", default: "Title" } },
  root,
})
const held = { "deck/card@1": card(1), "deck/card@2": card(2, { type: "circle", name: "Card" }) }

async function deckHolding(definitions: object) {
  const deck = `defs${randomBytes(6).toString("hex")}` as never
  await createDoom(pool, { deck }, email)
  await admin.query(
    `update deck.doom_node set node = node || jsonb_build_object('definitions', $3::jsonb)
     where deck = $1 and id = $2`,
    [deck, startIds.deck, JSON.stringify(definitions)],
  )
  return deck
}

const placing = (node: doom.NodeId, v: number): doom.Write[] => [
  { node, prop: "type", value: "frame" },
  { node, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
  { node, prop: "box", value: box },
  { node, prop: "origin", value: { block: "deck/card", v, props: { title: "Q3" } } },
]

async function opened(deck: never) {
  const answer = await openDoom(pool, { deck }, email)
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  const fold = doom.readFold(JSON.parse(JSON.stringify(answer.fold)))
  if (fold === undefined) throw new Error("fold unread")
  return fold
}

it("opens a deck that carries definitions, one of them refused by Doom's reader, with every other layer intact", async () => {
  const deck = await deckHolding(held)
  const fold = await opened(deck)
  const definitions = doom.propOf(doom.deckNode(fold), "definitions")
  expect(definitions).toEqual(held)
  const { parts, definition } = doom.deckParts(definitions)
  expect(parts("deck/card@1")).toMatchObject({ v: 1 })
  expect(definition("deck/card@2")).toMatchObject({ refused: "definition", field: "root.type" })
  expect(doom.childrenOf(fold, startIds.slide).length).toBeGreaterThan(0)
})

it("lands a block that names a definition the deck holds, and one naming a definition it lacks as plain layers", async () => {
  const deck = await deckHolding(held)
  const node = doom.nodeId("t:900")
  const landed = await editDoom(
    pool,
    { deck, edit: { once: "place", author: person, writes: placing(node, 1) } },
    byPerson(email),
  )
  expect(landed).toMatchObject({ ok: true })
  const fold = await opened(deck)
  expect(doom.propOf(fold.nodes.get(node), "origin")).toEqual({ block: "deck/card", v: 1, props: { title: "Q3" } })
  const missing = await editDoom(
    pool,
    { deck, edit: { once: "missing", author: person, writes: placing(doom.nodeId("t:901"), 3) } },
    byPerson(email),
  )
  expect(missing).toMatchObject({ ok: true })
  expect((await opened(deck)).nodes.get(doom.nodeId("t:901"))).not.toHaveProperty("origin")
})

it("stores a definition Doom's reader accepts exactly as sent, and refuses one it refuses, storing nothing", async () => {
  const deck = await deckHolding(held)
  const stored = async () =>
    (await admin.query("select id, node from deck.doom_node where deck = $1 order by id", [deck])).rows
  const define = (v: number, root?: unknown) =>
    editDoom(
      pool,
      {
        deck,
        edit: {
          once: `define${String(v)}`,
          author: person,
          writes: [{ node: startIds.deck, prop: `definitions.deck/card@${String(v)}`, value: card(v, root) }],
        },
      },
      byPerson(email),
    )
  const before = await stored()
  expect(await define(4, { type: "circle", name: "Card" })).toMatchObject({
    ok: false,
    refused: "shape",
    prop: "definitions.deck/card@4",
    field: expect.stringContaining("deck/card@4 is refused"),
  })
  expect(await stored()).toEqual(before)
  expect(await define(3)).toMatchObject({ ok: true })
  const deckRow = (await stored()).find((row) => row.id === startIds.deck)
  expect(deckRow.node.definitions["deck/card@3"]).toEqual(card(3))
})

it("refuses a version on a block of ours and leaves the stored deck as it was", async () => {
  const deck = `defs${randomBytes(6).toString("hex")}` as never
  await createDoom(pool, { deck }, email)
  const stored = async () =>
    (await admin.query("select id, node from deck.doom_node where deck = $1 order by id", [deck])).rows
  const before = await stored()
  const node = doom.nodeId("t:910")
  const writes = placing(node, 2).map((write) =>
    write.prop === "origin" ? { ...write, value: { block: "statement", v: 2, props: { title: "Q3" } } } : write,
  )
  const refused = await editDoom(pool, { deck, edit: { once: "versioned", author: person, writes } }, byPerson(email))
  expect(refused).toMatchObject({ ok: false, refused: "shape", node, prop: "origin" })
  expect(await stored()).toEqual(before)
})

const named = (fold: doom.Doom) =>
  [...fold.nodes.values()].flatMap((node) => {
    const origin = doom.propOf(node, "origin")
    return origin?.block === "deck/card" ? [{ v: origin.v ?? 1, shown: doom.onDeck(fold.nodes, node.id) }] : []
  })

it("keeps a deleted block's layers for undo until the removal job takes them, and holds no version for them", async () => {
  const deck = await deckHolding({ "deck/card@1": card(1) })
  const node = doom.nodeId("t:930")
  const edit = (once: string, writes: readonly doom.Write[]) =>
    editDoom(pool, { deck, edit: { once, author: person, writes } }, byPerson(email))
  expect(await edit("place", placing(node, 1))).toMatchObject({ ok: true })
  expect(await edit("delete", [{ node, prop: "parent", value: null }])).toMatchObject({ ok: true })
  expect(named(await opened(deck))).toEqual([{ v: 1, shown: false }])
  expect(await edit("free", [{ node: startIds.deck, prop: "definitions.deck/card@1", value: null }])).toMatchObject({
    ok: true,
  })
  const freed = await opened(deck)
  expect(doom.propOf(doom.deckNode(freed), "definitions")).toBeUndefined()
  expect(named(freed)).toEqual([{ v: 1, shown: false }])
  await admin.query("update deck.doom_edit set landed = now() - make_interval(days => 8) where deck = $1", [deck])
  let removed = 0
  for (let each = await removeDeletedLayers(pool); each > 0; each = await removeDeletedLayers(pool)) removed += each
  expect(removed).toBeGreaterThan(0)
  const gone = await opened(deck)
  expect(gone.nodes.has(node)).toBe(false)
  expect(named(gone)).toEqual([])
})
