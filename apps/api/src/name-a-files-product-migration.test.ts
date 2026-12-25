import { Client } from "pg"
import { expect, it } from "vitest"

import { listDecks } from "./doom/deck-list.js"
import { listDoom } from "./doom/deck-pages.js"
import { applySchema } from "./platform/schema.js"
import { migrations } from "./platform/testing/migrations.js"
import { unmigratedDatabase } from "./testing/harness.js"

it("lists a deck stored before products as a deck and leaves its stored document as it was", async () => {
  const database = await unmigratedDatabase()
  const db = new Client({ connectionString: database.admin })
  try {
    await db.connect()
    await applySchema(db, migrations.slice(0, 66))
    await db.query("insert into session.account (email) values ('a@example.com')")
    await db.query("insert into deck.doom (id, owner, rev, name) values ('old', 'a@example.com', 1, 'Old')")
    await db.query(`insert into deck.doom_node (deck, id, type, node, revs)
      values ('old', 's:1', 'deck', '{"id":"s:1","rev":1,"type":"deck","name":"Old"}', '{"type":1,"name":1}')`)
    await db.query(`insert into deck.template (id, deck, owner, author_name, author_handle, name)
      values ('t1', 'old', 'a@example.com', 'A', 'a', 'Old')`)
    const stored = async () => (await db.query("select node, revs from deck.doom_node where deck = 'old'")).rows
    const before = await stored()

    await applySchema(db)

    expect((await listDecks(db, "a@example.com", ["deck"])).decks).toMatchObject([{ deck: "old", product: "deck" }])
    expect(await listDoom(db, "a@example.com", undefined, 5)).toMatchObject({
      decks: [{ deck: "old", product: "deck" }],
    })
    expect((await db.query("select product from deck.template")).rows).toEqual([{ product: "deck" }])
    expect(await stored()).toEqual(before)
  } finally {
    await db.end()
  }
})
