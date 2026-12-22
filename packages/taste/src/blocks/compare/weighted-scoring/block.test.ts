import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const drawn = (props: object) => block("weighted-scoring", props, { theme: styles[0]!.theme, size: formats[0]!.size })
const named = (node: doom.TreeNode | undefined, name: string) => node?.children?.find((child) => child.name === name)
const words = (node: doom.TreeNode | undefined) =>
  (node?.props as { text?: { chars: string } } | undefined)?.text?.chars
const scores = (tree: doom.TreeNode) => named(tree, "Scores")!

describe("the weighted scoring", () => {
  it("works out each weighted total and orders the options by it, best first", () => {
    const rows = (scores(drawn({})).children ?? []).filter((row) => row.name?.startsWith("Option: "))
    expect(rows.map((row) => row.name)).toEqual([
      "Option: Shared service",
      "Option: Hybrid model",
      "Option: Outsource",
      "Option: Keep in-house",
    ])
    expect(rows.map((row) => words(named(named(row, "Total"), "Score")))).toEqual(["74", "67", "63", "60"])
  })

  it("prints each weight under its criterion, names the scale, and marks the baseline and the chosen option", () => {
    const tree = drawn({})
    const header = named(scores(tree), "Header")!
    expect(words(named(named(header, "Service quality"), "Weight"))).toBe("35%")
    expect(words(named(tree, "Scale"))).toBe("Scored from 0, worst, to 100, best")
    const first = named(scores(tree), "Option: Shared service")
    expect(words(named(named(first, "Option"), "Chosen"))).toBe("Chosen")
    expect(words(named(named(named(scores(tree), "Option: Keep in-house"), "Option"), "Baseline"))).toBe("Current")
  })

  it("writes Not scored for an empty score and reads that option's total as Incomplete, last", () => {
    const tree = drawn({
      rows: [
        ["Option", "Quality", "Speed"],
        ["Keep", "50", "90"],
        ["Change", "", "70"],
      ],
      weights: [50, 50],
      baseline: "Keep",
      focus: "",
    })
    const last = (scores(tree).children ?? []).at(-1)!
    expect(last.name).toBe("Option: Change")
    expect(words(named(named(last, "Total"), "Score"))).toBe("Incomplete")
  })

  it("refuses weights that do not add to 100 and a missing baseline", () => {
    expect(refusal("weighted-scoring", { weights: [35, 25, 20, 10] }).message).toMatch(/add to 90%/)
    expect(refusal("weighted-scoring", { baseline: "Do nothing" }).field).toBe("baseline")
  })

  it("notes one option, a sixth, one criterion, an eighth, a cost criterion and an unexplained choice, and draws them", () => {
    const field = (options: number, criteria: number, first = "Quality") => ({
      rows: [
        ["Option", ...Array.from({ length: criteria }, (_, at) => (at === 0 ? first : `Fit ${String(at + 1)}`))],
        ...Array.from({ length: options }, (_, at) => [
          `Option ${String(at + 1)}`,
          ...Array.from({ length: criteria }, () => String(50 + at)),
        ]),
      ],
      weights: Array.from({ length: criteria }, () => 100 / criteria),
      baseline: "Option 1",
      focus: "",
    })
    expect(pastLimit("weighted-scoring", field(5, 4))).toEqual({ notes: [], problems: [] })
    for (const [props, said] of [
      [field(1, 4), /^rows block-count: 1 option has nothing/],
      [field(6, 4), /^rows block-count: 6 options are more than the 5/],
      [field(3, 1), /^rows block-count: 1 criterion needs no weights/],
      [field(3, 8), /^rows block-count: 8 criteria are more than the 7/],
      [field(3, 2, "Running cost"), /^rows block-form: "Running cost" scores cost/],
      [{ focus: "Outsource" }, /^reason block-form: "Outsource" is chosen but "Shared service"/],
    ] as const)
      expect(pastLimit("weighted-scoring", props)).toEqual({ notes: [expect.stringMatching(said)], problems: [] })
  })
})
