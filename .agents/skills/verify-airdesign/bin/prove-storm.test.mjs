import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { readStorm } from "./prove-storm.mjs"
import { rowsOf } from "./prove-sets.mjs"

describe("the storm box", () => {
  const answer = ({ failures = [], broken = [], seeds = 903 } = {}) =>
    `$ node tooling/storm/storm.mjs\n${JSON.stringify({
      traces: { replayed: 15, broken },
      seeds,
      runs: { blocks: { seeds: 118, counts: {} }, plain: { seeds: 785, counts: {} } },
      seconds: 15.9,
      msPerSeed: 17.6,
      failures,
    })}\n`
  const rule = {
    seed: 6,
    mix: "plain",
    rule: "edits-kept",
    step: 200,
    detail: "a: type a5-4 neither landed nor was told",
  }
  const stormBox = () => rowsOf("STORE").find(({ box }) => box === "Storm")
  const runBox = async (ran, files = { tracked: [{}, {}, {}, {}, {}], fixed: [{}] }) => {
    const repo = mkdtempSync(path.join(os.tmpdir(), "prove-storm-"))
    mkdirSync(path.join(repo, "tests/storm"), { recursive: true })
    writeFileSync(path.join(repo, "tests/storm/faults.json"), JSON.stringify(files))
    const argv = []
    try {
      const result = await stormBox().run({
        repo,
        exec: async (command) => {
          argv.push(command)
          return ran
        },
      })
      return { result, argv }
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  }

  it("passes a clean run and counts the tracked faults that failed as tracked", async () => {
    const { result, argv } = await runBox({ status: 0, output: answer() })
    expect(argv).toEqual([["pnpm", ["storm", "--json"]]])
    expect(result).toEqual({
      status: "PASS",
      evidence:
        "118 blocks and 785 plain seeds, 15 saved traces replayed, tracked faults failing as tracked: 5, 0 broke a rule",
    })
  })

  it("passes a run where only tracked faults fail, as storm itself does", async () => {
    const { result } = await runBox({ status: 0, output: answer() }, { tracked: [{}], fixed: [] })
    expect(result.status).toBe("PASS")
    expect(result.evidence).toContain("tracked faults failing as tracked: 1")
  })

  it("fails a run that broke a rule and names the seed", async () => {
    const { result } = await runBox({ status: 1, output: answer({ failures: [rule] }) })
    expect(result).toEqual({
      status: "FAIL",
      evidence: "plain seed 6 broke edits-kept at step 200",
      rerun: "pnpm storm --mix plain --seed 6",
    })
  })

  it("fails a run where a saved trace changed and names the trace", async () => {
    const broken = [{ id: "refused-detach-loses-move", as: "other" }]
    const { result } = await runBox({ status: 1, output: answer({ broken }) })
    expect(result).toEqual({
      status: "FAIL",
      evidence: "trace refused-detach-loses-move changed",
      rerun: "pnpm storm --fault refused-detach-loses-move",
    })
  })

  it("fails on a nonzero exit even when the answer names nothing", () => {
    expect(readStorm({ status: 1, output: answer() }).status).toBe("FAIL")
  })

  it("is not run when storm could not start", async () => {
    const error = JSON.stringify({ error: "Cannot read tests/storm/faults.json" })
    expect((await runBox({ status: 2, output: `${error}\n` })).result).toEqual({
      status: "NOT RUN",
      evidence: "storm could not run: Cannot read tests/storm/faults.json",
    })
    const crashed = await runBox({ status: 1, output: "node:internal/modules\nSyntaxError: Unexpected token\n" })
    expect(crashed.result.status).toBe("NOT RUN")
    expect(crashed.result.evidence).toContain("storm printed no answer, exit 1")
    expect((await runBox({ status: 0, output: answer({ seeds: 0 }) })).result.status).toBe("NOT RUN")
  })

  it("does not read storm's prose line any more", () => {
    const prose =
      "storm: 118 blocks and 785 plain seeds from tooling/storm/pr-seeds.json, and 15 saved traces, in 15.9 s: 0 broke a rule, 0 traces changed\n"
    expect(readStorm({ status: 0, output: prose }).status).toBe("NOT RUN")
  })
})
