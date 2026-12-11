import { describe, expect, it } from "vitest"
import { readBlockArgs, table, UsageError, verdictLine } from "./prove-block.mjs"

const box = (name, status, evidence = "ok", more = {}) => ({ box: name, status, evidence, seconds: 1, ...more })
const all = (status) =>
  ["Input", "Sizes", "Styles", "Hard data", "Old decks", "Bound", "Views"].map((name) => box(name, status))

describe("prove --block reads its flags", () => {
  it("takes one block, a list, all, or the blocks a diff touches", () => {
    expect(readBlockArgs(["--block", "bar"]).block).toBe("bar")
    expect(readBlockArgs(["--block", "bar,line", "--jobs", "4", "--json"])).toMatchObject({ jobs: 4, json: true })
    expect(readBlockArgs(["--set", "block", "--base", "main"])).toMatchObject({ set: "block", base: "main" })
  })

  it("refuses a run that names no block, names two ways, or names another set", () => {
    expect(() => readBlockArgs([])).toThrow(UsageError)
    expect(() => readBlockArgs(["--block", "bar", "--set", "BLOCK"])).toThrow(/name the blocks/)
    expect(() => readBlockArgs(["--set", "STORE"])).toThrow(/takes --set BLOCK/)
    expect(() => readBlockArgs(["--block"])).toThrow(/needs a value/)
    expect(() => readBlockArgs(["--block", "bar", "--jobs", "0"])).toThrow(/whole number/)
  })

  it("runs one box when asked, by its name in any case", () => {
    expect(readBlockArgs(["--block", "bar", "--only", "old decks"]).only).toBe("Old decks")
    expect(() => readBlockArgs(["--block", "bar", "--only", "Colours"])).toThrow(/--only takes one box/)
  })
})

describe("prove --block shows one table", () => {
  it("shows each box of one block with its evidence and the input that failed", () => {
    const done = [
      ...all("PASS").slice(0, 5),
      box("Bound", "FAIL", "parts at 98 items held the thread 62550 ms", { input: { parts: [1] } }),
      box("Views", "NOT RUN", "could not run: no views"),
    ]
    const { lines, failed } = table([{ name: "figure", boxes: done }])
    expect(failed).toBe(1)
    expect(lines.find((line) => line.startsWith("Bound"))).toContain("FAIL")
    expect(lines).toContain(`${"".padEnd(28)}input: {"parts":[1]}`)
    expect(lines).toContain(`${"".padEnd(28)}next: pnpm prove --block figure --only "Bound"`)
  })

  it("counts failing blocks, not failing boxes, and groups many blocks by box", () => {
    const two = [
      {
        name: "bar",
        boxes: [...all("PASS").slice(0, 1), box("Sizes", "FAIL", "resize overlaps"), ...all("PASS").slice(2)],
      },
      {
        name: "line",
        boxes: all("PASS").map((each) => (each.box === "Views" ? { ...each, status: "NOT RUN" } : each)),
      },
    ]
    const { lines, failed } = table(two)
    expect(failed).toBe(1)
    expect(lines.find((line) => line.trim().startsWith("Sizes"))).toMatch(/1 fail, +0 could not run, +1 pass: bar/)
    expect(lines.find((line) => line.trim().startsWith("Views"))).toMatch(/0 fail, +1 could not run/)
    expect(lines).toContain("  bar Sizes: resize overlaps")
    expect(lines).toContain('    next: pnpm prove --block bar --only "Sizes"')
  })

  it("names every failing block in the verdict line, so a red run says which blocks without the table", () => {
    const failing = (name) => ({ name, boxes: [box("Old decks", "FAIL", "label kept its old number")] })
    const passing = (name) => ({ name, boxes: all("PASS") })
    const three = [failing("context-map"), passing("bar"), failing("gap-analysis"), failing("threat-model")]
    expect(verdictLine(table(three), 253)).toBe(
      "FAIL: 3 of 253 blocks fail a box (context-map, gap-analysis, threat-model)",
    )
    expect(verdictLine(table([passing("bar")]), 1)).toBe("PASS: 0 of 1 block fail a box")
  })
})
