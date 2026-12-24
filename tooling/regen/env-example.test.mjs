import assert from "node:assert/strict"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { exampleStale } from "./env-example.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

test("the settings load in plain Node, as pnpm regen reads them, and the committed example matches them", async () => {
  assert.deepEqual(await exampleStale(repoRoot), [])
})
