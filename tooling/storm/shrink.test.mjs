import assert from "node:assert/strict"
import { test } from "node:test"
import { shrink, withoutTrailingZeros } from "./shrink.mjs"

const world =
  (fails) =>
  async ({ draws, steps, actors }) => {
    const used = draws.slice(0, steps)
    return { draws: used, finding: fails({ draws: used, steps, actors }) ? { rule: "edits-kept" } : undefined }
  }

const failed = (draws, actors = ["a", "b", "agent"]) => ({
  draws,
  steps: draws.length,
  actors,
  finding: { rule: "edits-kept" },
})

test("keeps only the draws a failure needs, and drops trailing zeros", async () => {
  const needs = ({ draws }) => draws.includes(7) && draws.includes(9)
  const small = await shrink({ run: world(needs), failed: failed([3, 7, 4, 4, 9, 2, 8, 0, 0]) })
  assert.deepEqual(small.draws, [7, 9])
  assert.equal(small.steps, 2)
  assert.deepEqual(small.finding, { rule: "edits-kept" })
})

test("drops every actor the failure does not need", async () => {
  const needs = ({ actors, draws }) => actors.includes("b") && draws.includes(5)
  const small = await shrink({ run: world(needs), failed: failed([1, 5, 2]) })
  assert.deepEqual(small.actors, ["b"])
  assert.deepEqual(small.draws, [5])
})

test("keeps the rule the failure broke, not another one", async () => {
  const run = world(({ draws }) => draws.includes(6))
  const other = async (candidate) => {
    const outcome = await run(candidate)
    return outcome.finding === undefined && candidate.draws.length > 0
      ? { ...outcome, finding: { rule: "settles" } }
      : outcome
  }
  const small = await shrink({ run: other, failed: failed([2, 6, 3]) })
  assert.deepEqual(small.draws, [6])
})

test("stops at its budget of tries", async () => {
  let runs = 0
  const run = async ({ draws }) => {
    runs += 1
    return { draws, finding: { rule: "edits-kept" } }
  }
  const small = await shrink({ run, failed: failed([4, 4, 4, 4]), tries: 3 })
  assert.equal(runs, 3)
  assert.equal(small.tries, 3)
})

test("treats trailing zeros as absent, since a missing draw is a zero", () => {
  assert.deepEqual(withoutTrailingZeros([0, 3, 0, 0]), [0, 3])
  assert.deepEqual(withoutTrailingZeros([0, 0]), [])
})

test("keeps only candidates that break the same rule in the same way", async () => {
  const run = async ({ draws, steps }) => {
    const used = draws.slice(0, steps)
    const kind = used.includes(9) ? "look-then-data" : used.includes(7) ? "call-then-redraw" : undefined
    return { draws: used, finding: kind === undefined ? undefined : { rule: "write-kept", kind } }
  }
  const small = await shrink({
    run,
    failed: { draws: [7, 3, 9], steps: 3, actors: ["a"], finding: { rule: "write-kept", kind: "look-then-data" } },
  })
  assert.deepEqual(small.draws, [9])
  assert.deepEqual(small.finding, { rule: "write-kept", kind: "look-then-data" })
})
