import { type DeckId, doomRoutes, formatHeaders, stampFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, expect, it } from "vitest"

import { openPool } from "./index.js"
import type { Sql } from "./platform/pool.js"
import { openDoom } from "./doom/doom-deck.js"
import { storedBytes, streamedOpen } from "./doom/streamed-open.js"
import { ask, postgresInfo } from "./testing/harness.js"
import { plant } from "./testing/limits-grid/grid-corners.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let db: Sql
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const { Client } = await import("pg")
  const admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const name = (await admin.query<{ name: string }>("select current_database() as name")).rows[0]!.name
  await admin.query(`alter database "${name}" set deck.size_limit = '${String(4 * doom.limits.deckBytes)}'`)
  await admin.end()
  stack = await sharingStack()
  const pool = openPool(info.deck, "streamed-open")
  db = pool
  close = () => pool.end()
}, 120_000)

afterAll(async () => {
  await close()
  await stack.close()
}, 60_000)

it("opens a deck an older build left past the layer limit in pieces, to the same bytes as opening it whole", async () => {
  const owner = await stack.person("older")
  const texts = Math.ceil((1.2 * doom.limits.deckBytes) / 17_000)
  const planted = await plant(stack, owner, { name: "older", shape: "styled", texts, perSlide: 100, per: 10 })
  expect(planted.texts).toBe(texts)
  const deck = planted.deck as DeckId
  expect(await storedBytes(db, deck)).toBeGreaterThan(doom.limits.deckBytes)
  await stack.edit(owner, deck, [{ node: "x:3", prop: "parent", value: null }] as never)
  const email = (await db.query<{ owner: string }>("select owner from deck.doom where id = $1", [deck])).rows[0]!.owner
  for (const asked of [
    { deck },
    { deck, onces: [] },
    { deck, onces: ["nothing"], after: 1 },
    { deck, held: ["x:3"] },
  ]) {
    const streamed = await streamedOpen(db, asked, email)
    if (!("pieces" in streamed)) throw new Error("not streamed")
    const pieces: string[] = []
    for await (const piece of streamed.pieces()) pieces.push(piece)
    expect(pieces.length).toBeGreaterThanOrEqual(2 * Math.floor(texts / 200))
    expect(pieces.join("")).toBe(JSON.stringify(stampFormat(await openDoom(db, asked, email))))
  }
  const before = JSON.stringify(stampFormat(await openDoom(db, { deck }, email)))
  const opening = await streamedOpen(db, { deck }, email)
  if (!("pieces" in opening)) throw new Error("not streamed")
  const read: string[] = []
  for await (const piece of opening.pieces()) {
    if (read.length === 1) await stack.edit(owner, deck, [{ node: "x:4", prop: "parent", value: null }] as never)
    read.push(piece)
  }
  const after = JSON.stringify(stampFormat(await openDoom(db, { deck }, email)))
  expect(after).not.toBe(before)
  expect(read.join("")).toBe(before)
  const reply = await ask(stack.base, "POST", doomRoutes.open.path, { deck }, owner.cookie, formatHeaders)
  expect(reply.status).toBe(200)
  expect(reply.text).toBe(JSON.stringify(stampFormat(await openDoom(db, { deck }, email))))
}, 600_000)
