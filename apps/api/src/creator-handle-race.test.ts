import { accountRoutes } from "@airdesign/catalog"
import { Client } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask, postgresInfo } from "./testing/harness.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let held = new Client()

beforeAll(async () => {
  stack = await sharingStack()
  held = new Client({ connectionString: (await postgresInfo()).admin })
  await held.connect()
})

afterAll(async () => {
  await held.end()
  await stack.close()
})

async function blockedOnHandle(): Promise<void> {
  const own = (await held.query<{ pid: number }>("select pg_backend_pid() as pid")).rows[0]?.pid
  for (;;) {
    const waiting = await stack.admin.query(
      "select 1 from pg_stat_activity where wait_event_type = 'Lock' and query like '%free_handle%' and pid <> $1",
      [own],
    )
    if (waiting.rows.length > 0) return
    await new Promise((resolve) => setImmediate(resolve))
  }
}

it("takes the next free handle when another rename takes the same one first, and never answers 500", async () => {
  const first = await stack.person("first")
  const second = await stack.person("second")
  await held.query("begin")
  await held.query(
    "update session.account set name = 'Race Name', handle = session.free_handle('Race Name') where email = $1",
    [first.email],
  )
  const renamed = ask(stack.base, "POST", accountRoutes.name.path, { name: "Race Name" }, second.cookie)
  await blockedOnHandle()
  await held.query("commit")
  const answer = await renamed
  expect(answer.status).toBe(200)
  expect((answer.json as { account: { handle: string } }).account.handle).toBe("race-name-2")
  const handles = await stack.admin.query("select handle from session.account where email = any($1) order by handle", [
    [first.email, second.email],
  ])
  expect(handles.rows).toEqual([{ handle: "race-name" }, { handle: "race-name-2" }])
})
