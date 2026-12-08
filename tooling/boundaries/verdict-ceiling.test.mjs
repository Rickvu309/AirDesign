import assert from "node:assert/strict"

import { readVerdictCeiling, reportArguments, verdictCeilingFault } from "./verdict-ceiling.mjs"

assert.equal(readVerdictCeiling('{ "failingPairs": 12 }'), 12)
assert.throws(() => readVerdictCeiling('{ "failingPairs": -1 }'), /whole number/)
assert.throws(() => readVerdictCeiling("{}"), /whole number/)

assert.equal(verdictCeilingFault({ ceiling: 12, mainCeiling: 12 }), undefined)
assert.equal(verdictCeilingFault({ ceiling: 9, mainCeiling: 12 }), undefined, "lowering the ceiling is allowed")
assert.match(verdictCeilingFault({ ceiling: 13, mainCeiling: 12 }), /above origin\/main \(12\); it only goes down/)
assert.equal(verdictCeilingFault({ ceiling: 13, mainCeiling: undefined }), undefined)

assert.deepEqual(reportArguments(["--report"]), { report: true, final: false })
assert.deepEqual(reportArguments(["--report", "--final"]), { report: true, final: true })
assert.deepEqual(reportArguments([]), { report: false, final: false })
assert.throws(() => reportArguments(["--final"]), /--final goes with --report/)

console.log("verdict-ceiling tests passed")
