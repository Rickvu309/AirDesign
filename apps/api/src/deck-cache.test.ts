import { randomBytes } from "node:crypto"
import { readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import type { Sql } from "./platform/pool.js"
import { DeckCache } from "./doom/deck-cache.js"
import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { deleteDecks, trashDeck } from "./doom/deck-list.js"
import { startIds } from "./doom/doom-start.js"

let db: Sql
let admin = new Client()
let close = async () => {}
const person: doom.Author = { kind: "person", id: "tab-1" }

beforeAll(async () => {
  const info = await postgresInfo()
  const pool = openPool(info.deck, "deck-cache")
  db = pool
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  close = async () => {
    await Promise.all([pool.end(), admin.end()])
  }
})

afterAll(async () => {
  await close()
})

async function account(): Promise<string> {
  const email = `cache${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
  return email
}

function newDeck(): DeckId {
  const read = readDeckId(randomBytes(16).toString("hex"))
  if (!read.ok) throw new Error("deck id")
  return read.deck
}

async function fresh(deck: DeckId, email: string) {
  const answer = await openDoom(db, { deck, onces: [] }, email)
  if (!answer.ok) throw new Error(answer.refusal)
  return doom.foldToJson(doom.readFold(answer.fold)!)
}

async function cached(cache: DeckCache, deck: DeckId, email: string) {
  const answer = await cache.open(db, deck, email)
  if (!answer.ok) throw new Error(answer.refusal)
  return doom.foldToJson(answer.fold)
}

function counting(): { readonly sql: Sql; readonly count: () => number } {
  let queries = 0
  const query = (text: string, values?: unknown[]) => {
    queries += 1
    return db.query(text, values)
  }
  return { sql: { query } as unknown as Sql, count: () => queries }
}

let edits = 0
async function edit(deck: DeckId, email: string, writes: readonly Record<string, unknown>[]) {
  edits += 1
  const landed = await editDoom(
    db,
    { deck, edit: { once: `cache-${String(edits)}`, author: person, writes } },
    byPerson(email),
  )
  expect(landed.ok).toBe(true)
}

const parent = { id: startIds.slide, at: doom.orderKeyBetween(null, null) }

it("answers a deck from memory that matches a fresh read after every kind of change", async () => {
  const email = await account()
  const deck = newDeck()
  await createDoom(db, { deck }, email)
  const cache = new DeckCache()
  expect(await cached(cache, deck, email)).toEqual(await fresh(deck, email))

  await edit(deck, email, [
    { node: "c:1", prop: "type", value: "shape" },
    { node: "c:1", prop: "parent", value: parent },
  ])
  expect(await cached(cache, deck, email)).toEqual(await fresh(deck, email))

  const counted = counting()
  await edit(deck, email, [{ node: "c:1", prop: "opacity", value: 0.5 }])
  const caught = await cache.open(counted.sql, deck, email)
  expect(counted.count()).toBe(1)
  expect(caught.ok && doom.foldToJson(caught.fold)).toEqual(await fresh(deck, email))

  for (let at = 0; at < 3; at += 1)
    await edit(deck, email, [
      { node: "c:1", prop: "box", value: { x: at, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false } },
    ])
  await edit(deck, email, [{ node: "c:1", prop: "parent", value: null }])
  expect(await cached(cache, deck, email)).toEqual(await fresh(deck, email))

  await admin.query("delete from deck.doom_node where deck = $1 and id = 'c:1'", [deck])
  expect(await cached(cache, deck, email)).toEqual(await fresh(deck, email))

  await admin.query("update deck.doom set removals = removals + 1 where id = $1", [deck])
  expect(await cached(cache, deck, email)).toEqual(await fresh(deck, email))

  await admin.query("update deck.doom set runs = '{}'::jsonb where id = $1", [deck])
  expect(await cached(cache, deck, email)).toEqual(await fresh(deck, email))
})

it("reads a deck it already holds with one query", async () => {
  const email = await account()
  const deck = newDeck()
  await createDoom(db, { deck }, email)
  const cache = new DeckCache()
  await cache.open(db, deck, email)
  const counted = counting()
  await cache.open(counted.sql, deck, email)
  expect(counted.count()).toBe(1)
})

it("refuses a deck the caller may not read, and a deck in the trash", async () => {
  const email = await account()
  const deck = newDeck()
  await createDoom(db, { deck }, email)
  const cache = new DeckCache()
  await cache.open(db, deck, email)
  expect(await cache.open(db, deck, `other${email}`)).toEqual({ ok: false, refusal: "owner" })
  await admin.query("update deck.doom set trashed = now() where id = $1", [deck])
  expect(await cache.open(db, deck, email)).toEqual({ ok: false, refusal: "deck" })
})

it("keeps at most its budget of stored bytes and lets go of the least recently read decks first", async () => {
  const email = await account()
  const [first, second, third] = [newDeck(), newDeck(), newDeck()]
  for (const deck of [first, second, third]) await createDoom(db, { deck }, email)
  const stored = async (deck: DeckId) =>
    Number((await admin.query<{ size: string }>("select size from deck.doom where id = $1", [deck])).rows[0]!.size)
  const sizes = [await stored(first), await stored(second), await stored(third)]
  expect(Math.min(...sizes)).toBeGreaterThan(0)
  const cache = new DeckCache(sizes[0]! + sizes[1]!)
  await cache.open(db, first, email)
  await cache.open(db, second, email)
  expect(cache.bytes).toBe(sizes[0]! + sizes[1]!)
  await cache.open(db, first, email)
  await cache.open(db, third, email)
  expect(cache.bytes).toBe(sizes[0]! + sizes[2]!)
  const counted = counting()
  await cache.open(counted.sql, second, email)
  expect(counted.count()).toBeGreaterThan(1)
  expect(cache.bytes).toBeLessThanOrEqual(sizes[0]! + sizes[1]!)
})

it("never answers a deleted deck to the account that made a new deck under its id", async () => {
  const [first, second] = [await account(), await account()]
  const deck = newDeck()
  await createDoom(db, { deck }, first)
  await edit(deck, first, [
    { node: "c:1", prop: "type", value: "shape" },
    { node: "c:1", prop: "parent", value: parent },
    { node: "c:1", prop: "name", value: "first only" },
  ])
  const cache = new DeckCache()
  await cache.open(db, deck, first)
  await trashDeck(db, { deck }, first)
  await deleteDecks(db, { decks: [deck] }, first)
  await createDoom(db, { deck }, second)
  await edit(deck, second, [
    { node: "c:2", prop: "type", value: "shape" },
    { node: "c:2", prop: "parent", value: parent },
    { node: "c:2", prop: "name", value: "second only" },
  ])
  expect(await cached(cache, deck, second)).toEqual(await fresh(deck, second))
})
