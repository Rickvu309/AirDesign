import { Client } from "pg"
import { expect, it } from "vitest"

import { unmigratedDatabase } from "./testing/harness.js"
import { applySchema } from "./platform/schema.js"
import { migrations } from "./platform/testing/migrations.js"

it("charges each deck's saved edits and pictures to its owner at migration 59, so no total moves at deploy", async () => {
  const database = await unmigratedDatabase()
  const db = new Client({ connectionString: database.admin })
  try {
    await db.connect()
    expect(await applySchema(db, migrations.slice(0, 58))).toEqual({ applied: 58, at: 58 })
    await db.query("insert into session.account (email) values ('a@example.com'), ('b@example.com')")
    await db.query(`
      insert into deck.doom (id, owner, name, rev, runs, elements, slides, stored) values
        ('one', 'a@example.com', 'One', 1, '{}'::jsonb, 0, 0, 7000),
        ('two', 'a@example.com', 'Two', 1, '{}'::jsonb, 0, 0, 0),
        ('three', 'b@example.com', 'Three', 1, '{}'::jsonb, 0, 0, 500)
    `)
    await db.query(`
      insert into deck.media (key, deck, sha256, bytes) values
        ('k1', 'one', '${"a".repeat(64)}', 900),
        ('k2', 'three', '${"b".repeat(64)}', 40)
    `)
    expect(await applySchema(db)).toEqual({ applied: migrations.length - 58, at: migrations.length })

    const charged = await db.query("select deck, account, bytes::int as bytes from deck.edit_bytes order by deck")
    expect(charged.rows).toEqual([
      { deck: "one", account: "a@example.com", bytes: 7000 },
      { deck: "three", account: "b@example.com", bytes: 500 },
    ])
    const pictures = await db.query("select key, account from deck.media order by key")
    expect(pictures.rows).toEqual([
      { key: "k1", account: "a@example.com" },
      { key: "k2", account: "b@example.com" },
    ])
  } finally {
    await db.end()
  }
})
