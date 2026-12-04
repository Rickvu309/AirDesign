import { Client } from "pg"
import { expect, it } from "vitest"
import { unmigratedDatabase } from "./testing/harness.js"
import { applySchema } from "./platform/schema.js"
import { migrations } from "./platform/testing/migrations.js"

it("gives every account a unique handle from its name, never from its email", async () => {
  const database = await unmigratedDatabase()
  const db = new Client({ connectionString: database.admin })
  try {
    await db.connect()
    await applySchema(
      db,
      migrations.filter(({ id }) => id < 39),
    )
    await db.query(
      `insert into session.account (email, name) values
        ('a@example.com', 'Vũ Minh Quân'), ('b@example.com', 'vu minh quan'), ('c@example.com', ''),
        ('d@example.com', null), ('e@example.com', '林 Studio'), ('f@example.com', '!!!')`,
    )
    await applySchema(db, migrations)
    await db.query("insert into session.account (email) values ('new@example.com')")
    const { rows } = await db.query<{ email: string; handle: string }>(
      "select email, handle from session.account order by email",
    )
    const handles = Object.fromEntries(rows.map((row) => [row.email, row.handle]))
    expect(handles["a@example.com"]).toBe("vu-minh-quan")
    expect(handles["b@example.com"]).toBe("vu-minh-quan-2")
    expect(handles["e@example.com"]).toBe("studio")
    for (const email of ["c@example.com", "d@example.com", "f@example.com", "new@example.com"])
      expect(handles[email]).toMatch(/^creator-[0-9a-f]{6}$/)
    expect(new Set(rows.map((row) => row.handle)).size).toBe(rows.length)
    expect(rows.some((row) => row.handle.includes("example"))).toBe(false)
  } finally {
    try {
      await db.end()
    } finally {
      await database.drop()
    }
  }
})
