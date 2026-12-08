import "./test-home.ts"
import { existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { differs, keepEnvironment, project, run, tallyOf, trial } from "./fixture.ts"

vi.setConfig({ testTimeout: 30_000 })

keepEnvironment()

describe("the verdict", () => {
  it("finds no difference between two identical arms", async () => {
    const dir = project({ arms: { a: {}, b: {} }, primary: "turns" })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b")
    expect(done.code).toBe(0)
    expect(done.out).toContain("primary metric: turns (passed runs only)")
    expect(done.out).toMatch(/^passed +5 +5$/m)
    expect(done.out).toMatch(/^ {2}turns \(primary\) +5 \(4-6\) +5 \(4-6\)$/m)
    expect(done.out).toContain("pass rate: a 5/5, b 5/5; 0 points")
    expect(done.out).toContain("verdict: no difference shown in pass rate, turns (lowest adjusted p 1.000)")
    expect(done.out).toContain("not tested, shown to describe the runs only: model requests, tool calls")
    expect(differs(tallyOf((await run(dir, "show", "out", "--json")).out))).toEqual([])
  })

  it("finds a planted difference in the primary metric and only tests that metric", async () => {
    const dir = project({
      arms: { a: { env: { FAKE_TURNS: "4" } }, b: { env: { FAKE_TURNS: "8" } } },
      primary: "turns",
    })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--json")
    expect(done.code).toBe(0)
    const result = tallyOf(done.out)
    expect(result.tests.map((each) => each.metric)).toEqual(["passed", "turns"])
    expect(differs(result)).toEqual(["turns"])
    const turns = result.tests.find((each) => each.metric === "turns")!
    expect(turns.change).toEqual({ estimate: 4, low: 3, high: 5 })
    expect(turns.p).toBeCloseTo(2 / 252, 6)
    expect(turns.adjusted).toBeCloseTo(4 / 252, 6)
    const text = (await run(dir, "show", "out")).out
    expect(text).toContain(
      "turns: median a 5, b 9; shift +4 (95% CI +3 to +5), +80% (+60% to +100%); p 0.008, adjusted 0.016, differs",
    )
    expect(text).toContain("verdict: b differs from a in turns +80% (adjusted p 0.016).")
  })

  it("gives no verdict below five runs per arm, only numbers", async () => {
    const dir = project({
      arms: { a: { env: { FAKE_TURNS: "4" } }, b: { env: { FAKE_TURNS: "8" } } },
      primary: "turns",
    })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "3")
    expect(done.out).toContain("no verdict on pass rate: finished runs a 3, b 3; a test needs 5 per arm.")
    expect(done.out).toContain("no verdict on turns: passed runs a 3, b 3; a test needs 5 per arm.")
    expect(done.out).not.toContain("verdict:")
    expect(done.out).toMatch(/^ {2}turns \(primary\) +5 \(4-6\) +9 \(8-10\)$/m)
  })

  it("corrects for every metric when no primary is declared", async () => {
    const dir = project({ arms: { a: { env: { FAKE_TURNS: "4" } }, b: { env: { FAKE_TURNS: "8" } } } })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--json")
    const result = tallyOf(done.out)
    expect(result.primary).toBeNull()
    expect(result.tests.map((each) => each.metric)).toEqual([
      "passed",
      ...["turns", "requests", "toolCalls", "toolErrors", "denials", "tokensIn", "tokensOut", "seconds", "costUsd"],
    ])
    expect(differs(result)).toEqual([])
    expect((await run(dir, "show", "out")).out).toContain("Holm-adjusted over 10 tests")
  })

  it("tests pass rate first and keeps the costs of failed runs apart", async () => {
    const dir = project({ arms: { a: {}, b: { env: { FAKE_FAIL: "1", FAKE_TURNS: "1" } } }, primary: "turns" })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b")
    expect(done.out).toMatch(/^passed +5 +0$/m)
    expect(done.out).toMatch(/^failed +0 +5$/m)
    expect(done.out).toMatch(/^ {2}turns \(primary\) +5 \(4-6\) +-$/m)
    expect(done.out).toMatch(/^failed and cut-off runs, median \(range\), apart\n {2}turns +- +2 \(1-3\)$/m)
    expect(done.out.indexOf("pass rate:")).toBeLessThan(done.out.indexOf("no verdict on turns"))
    expect(done.out).toContain("pass rate: a 5/5, b 0/5; -100 points")
    expect(done.out).toContain("verdict: b differs from a in pass rate -100 points (adjusted p 0.008).")
    expect(done.out).toContain("no verdict on turns: passed runs a 5, b 0")
  })

  it("alternates arms a b b a so an order effect cannot hide", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    const planned = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "4", "--dry-run")
    expect(planned.out).toContain("01-a 02-b 03-b 04-a 05-a 06-b 07-b 08-a")
    expect(existsSync(path.join(dir, "out"))).toBe(false)
  })
})
