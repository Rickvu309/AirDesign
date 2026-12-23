import { Client } from "pg"
import { expect, it } from "vitest"

import { unmigratedDatabase } from "./testing/harness.js"
import { applySchema } from "./platform/schema.js"
import { migrations } from "./platform/testing/migrations.js"

it("keeps each reset a reset at migration 66 and holds every kind to its amounts", async () => {
  const database = await unmigratedDatabase()
  const db = new Client({ connectionString: database.admin })
  try {
    await db.connect()
    expect(await applySchema(db, migrations.slice(0, 65))).toEqual({ applied: 65, at: 65 })
    await db.query("insert into session.account (email) values ('ana@example.com')")
    await db.query(
      "insert into session.credit_history (email, once, at, cents) values ('ana@example.com', 'manual_a', now(), -500)",
    )
    expect(await applySchema(db)).toEqual({ applied: migrations.length - 65, at: migrations.length })
    expect((await db.query("select kind, cents, note, admin, takes from session.credit_history")).rows).toEqual([
      { kind: "reset", cents: -500, note: null, admin: null, takes: null },
    ])

    const insert = (once: string, kind: string, cents: number, extra = "null, null, null") =>
      db.query(
        `insert into session.credit_history (email, once, at, cents, kind, note, admin, takes)
         values ('ana@example.com', $1, now(), $2, $3, ${extra}) returning id`,
        [once, cents, kind],
      )
    const added = await insert("a1", "added", 10_000, "'Thanks', 'owner@example.com', null")
    const id = String(added.rows[0]?.id)
    await insert("t1", "taken back", -200, `null, 'owner@example.com', ${id}`)
    for (const [kind, cents, extra] of [
      ["reset", -400, undefined],
      ["reset", -500, "null, 'owner@example.com', null"],
      ["added", 0, "null, 'owner@example.com', null"],
      ["added", 10_001, "null, 'owner@example.com', null"],
      ["added", 500, undefined],
      ["added", 500, `'${"n".repeat(141)}', 'owner@example.com', null`],
      ["taken back", 100, `null, 'owner@example.com', ${id}`],
      ["taken back", -100, "null, 'owner@example.com', null"],
      ["spent", -100, undefined],
    ] as const) {
      await expect(insert(`bad-${kind}-${String(cents)}`, kind, cents, extra)).rejects.toThrow(/violates check/)
    }
  } finally {
    await db.end()
  }
})
