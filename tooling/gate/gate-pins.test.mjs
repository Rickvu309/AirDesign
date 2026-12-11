import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { testsFor } from "./gate.mjs"
import { pinnedBy, testReads } from "./test-reads.mjs"
import { same } from "../shared/same.mjs"

const root = fileURLToPath(new URL("../..", import.meta.url))

const inventory = [
  ...Array.from({ length: 300 }, (_, at) => `packages/document/src/t${String(at).padStart(3, "0")}.test.ts`),
  "tests/edit-replay.test.ts",
]

same(
  "a test that pins a changed file always runs, even past the budget, as the Doom exports pin must for a change to Doom's door",
  testsFor({
    map: { everything: false, unitTests: ["packages/document/", "tests/"], readers: [], parts: {} },
    related: [],
    inventory,
    changed: ["packages/document/src/t299.test.ts", "packages/document/src/x.ts"],
    pins: ["tests/edit-replay.test.ts"],
    seconds: { "packages/document/src/t299.test.ts": 99, "tests/edit-replay.test.ts": 40 },
  }).files,
  ["packages/document/src/t299.test.ts", "tests/edit-replay.test.ts"],
)

const pinCases = [
  ["apps/api/src/site-docs.test.ts", "packages/catalog/src/index.ts", "the tools page"],
  ["apps/api/src/site-docs.test.ts", "apps/api/src/platform/settings-table.ts", "the settings page"],
  ["apps/api/src/site-docs.test.ts", "apps/api/src/server.ts", "the routes page"],
  ["apps/api/src/migrations.test.ts", "apps/api/src/platform/frozen-migrations.json", "the tables a migration makes"],
  ["apps/api/src/fuzz.test.ts", "apps/api/src/server.ts", "a good request for every route"],
  ["apps/web/worker/api-forward.test.ts", "packages/catalog/src/browser-api-paths.ts", "the Worker's routes"],
]

const tests = new Set(pinCases.map(([test]) => test))
const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" })
  .trim()
  .split("\n")
  .filter((file) => !/\.test\.[a-z]+$/.test(file) || tests.has(file))
const reads = testReads(root, tracked)

for (const [test, changed, what] of pinCases)
  same(
    `${test} pins ${what}, so the gate runs it when ${changed} changes`,
    pinnedBy(reads, [changed]).includes(test),
    true,
  )
