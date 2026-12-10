import { randomBytes } from "node:crypto"
import { readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./index.js"
import type { Sql } from "./platform/pool.js"
import { createDoom, editDoom, runDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { standIn } from "./testing/stand-in.js"

let db: Sql
let admin = new Client()
let close = async () => {}

beforeAll(async () => {
  const info = await postgresInfo()
  const pool = openPool(info.deck, "run-record-bytes")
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

function counting(): { readonly sql: Sql; readonly rows: () => number } {
  let rows = 0
  const query = async (text: string, values?: unknown[]) => {
    const answer = await db.query(text, values)
    rows += answer.rows.length
    return answer
  }
  return { sql: { query } as unknown as Sql, rows: () => rows }
}

it("refuses a run past its byte bound before the run's edits leave the database", async () => {
  const email = `bytes${randomBytes(4).toString("hex")}@example.com`
  await admin.query("insert into session.account (email) values ($1)", [email])
  const read = readDeckId(randomBytes(16).toString("hex"))
  if (!read.ok) throw new Error("deck id")
  const deck: DeckId = read.deck
  await createDoom(db, { deck }, email)
  const author: doom.Author = { kind: "agent", id: "aira", run: "big" }
  for (let at = 0; at < 6; at += 1) {
    const writes = Array.from({ length: 10 }, (_, index) => {
      const node = `r:${String(at)}${String(index)}`
      return [
        { node, prop: "type", value: "shape" },
        { node, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
        { node, prop: "name", value: "n".repeat(150) },
      ]
    }).flat()
    const landed = await editDoom(
      db,
      { deck, edit: { once: `big-${String(at)}`, author, writes, ...(at === 0 ? { phase: "start" } : {}) } },
      standIn(email, author),
    )
    expect(landed.ok).toBe(true)
  }
  expect(await runDoom(db, { deck, run: "big" }, email)).toMatchObject({ ok: true })
  const counted = counting()
  expect(await runDoom(counted.sql, { deck, run: "big" }, email, 6_000)).toEqual({ ok: false, refusal: "size" })
  expect(counted.rows()).toBeLessThanOrEqual(4)
})
