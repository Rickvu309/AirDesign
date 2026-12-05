import { accountRoutes } from "@airdesign/catalog"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it } from "vitest"

import { ask } from "./testing/harness.js"
import { type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack()
})

afterAll(async () => {
  await stack.close()
})

const stem = fc.constantFrom(
  "Race Name",
  "race-name",
  " RACE  name!! ",
  "Rácé Nâme",
  "Đỗ Race",
  "x".repeat(40),
  "-- ",
  "日本",
)
const name = fc.oneof(
  { weight: 3, arbitrary: stem },
  { weight: 1, arbitrary: fc.tuple(stem, fc.string({ maxLength: 6 })).map(([one, two]) => `${one}${two}`.trim()) },
)
const handlePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

it("gives every person who renames at once a handle no one else holds, and never answers 500", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(
        name.filter((each) => each.length > 0),
        { minLength: 2, maxLength: 6 },
      ),
      async (names) => {
        const people = []
        for (let at = 0; at < names.length; at += 1) people.push(await stack.person("handle"))
        const answers = await Promise.all(
          people.map((person, at) =>
            ask(stack.base, "POST", accountRoutes.name.path, { name: names[at] }, person.cookie),
          ),
        )
        for (const answer of answers) expect(answer.status).toBe(200)
        const handles = answers.map((answer) => (answer.json as { account: { handle: string } }).account.handle)
        for (const handle of handles) expect(handle).toMatch(handlePattern)
        const held = await stack.admin.query<{ handle: string; email: string }>(
          "select handle, email from session.account where handle = any($1)",
          [handles],
        )
        expect(held.rows.map((row) => row.handle).sort()).toEqual([...handles].sort())
        expect(new Set(handles).size).toBe(handles.length)
      },
    ),
    { numRuns: 10 },
  )
}, 90_000)
