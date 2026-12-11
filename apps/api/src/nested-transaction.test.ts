import { randomBytes } from "node:crypto"
import type { DeckId } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { createDoom, editDoom } from "./doom/doom-deck.js"
import { byPerson } from "./doom/edit-by.js"
import { withDoomWrite } from "./doom/doom-write.js"
import { startIds } from "./doom/doom-start.js"
import { postgresInfo } from "./testing/harness.js"
import { inTransaction, openPool, withLock } from "./platform/pool.js"

let pool = openPool("postgres://unused")
let admin = new Client()
const email = `nested${randomBytes(4).toString("hex")}@example.com`

beforeAll(async () => {
  const info = await postgresInfo()
  await pool.end()
  pool = openPool(info.deck, "nested-transaction")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  await admin.query("create table if not exists public.nested_mark (mark text primary key)")
  await admin.query("grant select, insert, delete on public.nested_mark to public")
  await admin.query("insert into session.account (email) values ($1) on conflict do nothing", [email])
})

beforeEach(async () => {
  await admin.query("delete from public.nested_mark")
})

afterAll(async () => {
  await pool.end()
  await admin.end()
})

const marks = async () =>
  (await admin.query<{ mark: string }>("select mark from public.nested_mark order by mark")).rows.map(
    ({ mark }) => mark,
  )

it("rolls back a nested transaction's writes with the outer one, and keeps the outer one open after the inner one ends", async () => {
  await expect(
    inTransaction(pool, async (outer) => {
      await outer.query("insert into public.nested_mark values ('outer')")
      await withLock(outer, "nested", (inner) => inner.query("insert into public.nested_mark values ('inner')"))
      expect(await marks()).toEqual([])
      throw new Error("outer fails")
    }),
  ).rejects.toThrow("outer fails")
  expect(await marks()).toEqual([])
})

it("keeps the outer transaction's writes when a nested one fails", async () => {
  await inTransaction(pool, async (outer) => {
    await outer.query("insert into public.nested_mark values ('kept')")
    await expect(
      inTransaction(outer, async (inner) => {
        await inner.query("insert into public.nested_mark values ('kept')")
      }),
    ).rejects.toThrow(/duplicate key/)
    await outer.query("insert into public.nested_mark values ('after')")
  })
  expect(await marks()).toEqual(["after", "kept"])
})

it("answers the rev an edit first landed at when its once lands between the read and the write inside a deck write", async () => {
  const deck = `nested${randomBytes(6).toString("hex")}` as DeckId
  expect((await createDoom(pool, { deck, onces: [] }, email)).ok).toBe(true)
  const edit = {
    once: "raced",
    author: { kind: "person", id: "tab" },
    writes: [{ node: startIds.title, prop: "name", value: "Raced" }],
  }
  let raced = false
  const answer = await withDoomWrite(pool, deck, email, async (client) => {
    const query = client.query.bind(client) as (text: string, values?: unknown[]) => Promise<unknown>
    Object.assign(client, {
      query: async (text: string, values?: unknown[]) => {
        const answer = await query(text, values)
        if (!raced && text.includes("with recursive gone")) {
          raced = true
          await query("insert into deck.doom_edit (deck, rev, once, edit) values ($1, 1000, 'raced', '{}'::jsonb)", [
            deck,
          ])
        }
        return answer
      },
    })
    try {
      return await editDoom(client, { deck, edit }, byPerson(email))
    } finally {
      Object.assign(client, { query })
    }
  })
  expect(raced).toBe(true)
  expect(answer).toEqual({ ok: true, deck, rev: 1000 })
})
