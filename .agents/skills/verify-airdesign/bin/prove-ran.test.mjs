import { describe, expect, it } from "vitest"
import { onlyKinds, playwrightResult } from "./prove.mjs"

const log = "/run/journeys.log"
const spec = (title, status) => ({ ok: true, title, tests: [{ status }] })
const result = (report, asked) => playwrightResult({ status: 0 }, report, log, () => undefined, asked)

describe("playwrightResult, for a run that exits 0", () => {
  it("fails when a journey it was asked for is missing or skipped, and names it", () => {
    const report = {
      stats: { expected: 2, skipped: 1 },
      suites: [
        { specs: [spec("account-name", "expected"), spec("deck-view", "skipped")] },
        { suites: [{ specs: [spec("aira-panel", "expected")] }] },
      ],
    }
    expect(result(report, ["account-name", "aira-panel"])).toMatchObject({ passed: true, result: "PASSED 2/2" })
    expect(result(report, ["account-name", "deck-view", "zz-new"])).toMatchObject({
      passed: false,
      result: "FAILED 2/2, never ran: deck-view, zz-new",
    })
  })

  it.each([[undefined], [{ stats: { expected: 0, skipped: 3 } }]])("fails when no test ran", (report) => {
    expect(result(report)).toMatchObject({ passed: false, result: `FAILED before any test ran: ${log}` })
  })
})

describe("onlyKinds", () => {
  it("takes the steps prove has and refuses a misspelt one with their names", () => {
    expect(onlyKinds("journeys,look")).toEqual(["journeys", "look"])
    expect(() => onlyKinds("journey,look")).toThrow('--only does not know "journey"; the steps are unit-tests,')
    expect(() => onlyKinds("")).toThrow("--only does not know")
  })
})
