import { Client } from "pg"
import { expect, it } from "vitest"
import { unmigratedDatabase } from "./testing/harness.js"
import { applySchema } from "./platform/schema.js"
import { migrations } from "./platform/testing/migrations.js"

it("keeps existing accounts optional and asks new accounts for a name", async () => {
  const database = await unmigratedDatabase()
  const db = new Client({ connectionString: database.admin })
  try {
    await db.connect()
    await applySchema(
      db,
      migrations.filter(({ id }) => id < 17),
    )
    await db.query("insert into session.account (email) values ('existing@example.com')")
    await applySchema(
      db,
      migrations.filter(({ id }) => id <= 17),
    )
    await db.query("insert into session.account (email) values ('new@example.com')")
    expect((await db.query("select email, name from session.account order by email")).rows).toEqual([
      { email: "existing@example.com", name: "" },
      { email: "new@example.com", name: null },
    ])
    await db.query("update session.account set name = '林' where email = 'new@example.com'")
    await applySchema(
      db,
      migrations.filter(({ id }) => id <= 17),
    )
    expect((await db.query("select name from session.account where email = 'new@example.com'")).rows).toEqual([
      { name: "林" },
    ])
  } finally {
    try {
      await db.end()
    } finally {
      await database.drop()
    }
  }
})
