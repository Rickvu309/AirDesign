import { describe, expect, it } from "vitest"
import { nextCommand, readSetArgs, rowsFor, UsageError } from "./prove-sets.mjs"
import { readStates } from "./prove-visible.mjs"

describe("asking for the views and agents boxes", () => {
  it("runs only the named boxes when no set is given", () => {
    const flags = readSetArgs(["--views", "figure", "--style", "neutral,midnight", "--agents", "--against", "abc123"])
    expect(flags).toMatchObject({ views: "figure", style: "neutral,midnight", agents: true, base: "abc123" })
    expect(rowsFor(flags).map(({ box, check }) => [box, check])).toEqual([
      ["Views", "views"],
      ["Agents", "agents"],
    ])
  })

  it("runs both, the drawings and the design states in VISIBLE", () => {
    const flags = readSetArgs(["--set", "visible", "--views", "bar"])
    expect(rowsFor(flags).map(({ check }) => check)).toEqual(["judges", "drawings", "states", "views", "agents"])
  })

  it("refuses VISIBLE without a thing to draw", () => {
    expect(() => readSetArgs(["--set", "VISIBLE"])).toThrow(UsageError)
    expect(() => readSetArgs(["--set", "VISIBLE"])).toThrow("VISIBLE needs --views <block, kit piece or script file>")
  })

  it("names the same boxes again when one fails", () => {
    const flags = readSetArgs(["--views", "bar", "--agents", "--head", "feature"])
    expect(nextCommand(flags, { verdict: "NOT PROVEN", boxes: [{ evidence: "interrupted by SIGINT" }] })).toBe(
      "pnpm prove --views bar --agents --head feature",
    )
  })
})

describe("the design states box", () => {
  const ran = (stderr, passed) => ({
    status: passed ? 0 : 1,
    output: `${stderr}\n{"command":"prove","passed":${String(passed)}}\n`,
  })

  it("passes with nothing to draw when no state reads the change", () => {
    expect(readStates(ran("look      not run: left out by --only", true))).toEqual({
      status: "PASS",
      evidence: "no design state reads the changed files",
    })
  })

  it("carries the sheet's result line", () => {
    expect(readStates(ran("look      4 states   full lane   FAILED 1 of 4 states, findings 2 in 30 s", false))).toEqual(
      {
        status: "FAIL",
        evidence: "look 4 states full lane FAILED 1 of 4 states, findings 2 in 30 s",
      },
    )
  })

  it("is not a pass when prove printed no answer", () => {
    expect(readStates({ status: 1, output: "Error: boom" }).status).toBe("NOT RUN")
  })
})
