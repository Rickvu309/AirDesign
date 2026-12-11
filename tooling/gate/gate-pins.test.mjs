import { testsFor } from "./gate.mjs"
import { same } from "../shared/same.mjs"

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
