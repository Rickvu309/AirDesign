import assert from "node:assert/strict"

import { readVerdictCeiling, verdictCeilingFault } from "./verdict-ceiling.mjs"

assert.equal(readVerdictCeiling('{ "failingPairs": 12 }'), 12)
assert.throws(() => readVerdictCeiling('{ "failingPairs": -1 }'), /whole number/)
assert.throws(() => readVerdictCeiling("{}"), /whole number/)

assert.match(
  verdictCeilingFault({ count: 13, ceiling: 12, mainCeiling: 12 }),
  /13 failing verdict pairs, above the ceiling of 12/,
)
assert.equal(verdictCeilingFault({ count: 12, ceiling: 12, mainCeiling: 12 }), undefined)
assert.match(verdictCeilingFault({ count: 9, ceiling: 12, mainCeiling: 12 }), /lower failingPairs to 9/)
assert.equal(
  verdictCeilingFault({ count: 9, ceiling: 9, mainCeiling: 12 }),
  undefined,
  "lowering the ceiling is allowed",
)
assert.match(
  verdictCeilingFault({ count: 13, ceiling: 13, mainCeiling: 12 }),
  /above origin\/main \(12\); it only goes down/,
)
assert.equal(verdictCeilingFault({ count: 13, ceiling: 13, mainCeiling: undefined }), undefined)

console.log("verdict-ceiling tests passed")
