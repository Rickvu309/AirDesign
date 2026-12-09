import { describe, expect, it } from "vitest"
import { readSeeds, seedTable, startSeed } from "./prove-seeds.mjs"

const answer = (failures = [], broken = []) => ({
  runs: { blocks: { seeds: 1000 }, plain: { seeds: 1000 } },
  failures,
  traces: { replayed: 20, broken },
})
const fail = (seed, rule, mix = "blocks") => ({ seed, rule, mix })
const run = ({ main = answer(), head = answer() } = {}) =>
  readSeeds({ fixed: { main: answer(), head: answer() }, hunt: { main, head }, from: 7, seeds: 1000 })

describe("the seeds box", () => {
  it("starts the hunt from the head's hash, so three runs at one head hunt the same seeds", () => {
    expect(startSeed("9c5e24b2bc")).toBe(startSeed("9c5e24b2bc"))
    expect(startSeed("9c5e24b2bc")).not.toBe(startSeed("761506bae6"))
    expect(startSeed("ffffffffff")).toBeLessThan(2 ** 31)
  })

  it("counts each rule's failures on main and on head, and sorts seeds into head only, main only and changed", () => {
    const table = seedTable({
      main: [answer([fail(1, "write-kept"), fail(2, "undo-restores")])],
      head: [answer([fail(2, "write-kept"), fail(3, "edits-kept", "plain")])],
    })
    expect(table.rows).toEqual([
      { rule: "edits-kept", main: 0, head: 1 },
      { rule: "undo-restores", main: 1, head: 0 },
      { rule: "write-kept", main: 1, head: 1 },
    ])
    expect(table.headOnly).toEqual([["plain 3", "edits-kept"]])
    expect(table.mainOnly).toEqual([["blocks 1", "write-kept"]])
    expect(table.changed).toEqual([["blocks 2", "write-kept"]])
  })

  it("passes when a seed fails the same on both and names a seed only main fails as fixed", () => {
    const passed = run({
      main: answer([fail(5, "write-kept"), fail(6, "undo-restores")]),
      head: answer([fail(5, "write-kept")]),
    })
    expect(passed.status).toBe("PASS")
    expect(passed.evidence).toContain("fixed: fail only on main: blocks 6 (undo-restores)")
  })

  it("says a clean hunt is weak evidence, with the chance it finds a fault 1 seed in 10,000 shows", () => {
    expect(run().evidence).toContain("finds a fault 1 seed in 10,000 shows 10% of the time")
    expect(run().evidence).toContain("--minutes 10")
  })

  it("fails a seed only the head fails, with the command that replays it", () => {
    const failed = run({ head: answer([fail(9, "edits-kept", "plain")]) })
    expect(failed.status).toBe("FAIL")
    expect(failed.evidence).toContain("fail only on head: plain 9 (edits-kept)")
    expect(failed.rerun).toBe("pnpm storm --mix plain --seed 9")
  })

  it("fails a saved trace that changes on the head, and is not run when storm gave no answer", () => {
    expect(run({ head: answer([], [{ id: "kept-undo", as: "other" }]) }).status).toBe("FAIL")
    expect(run({ head: { error: "could not load" } })).toEqual({
      status: "NOT RUN",
      evidence: "storm on head gave no answer: could not load",
    })
  })
})
