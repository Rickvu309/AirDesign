import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const tree = (props: object) => block("benchmark-table", props, { theme: styles[0]!.theme, size: formats[0]!.size })
const named = (node: doom.TreeNode | undefined, name: string) => node?.children?.find((child) => child.name === name)

describe("the benchmark table", () => {
  it("draws each measure's standard down every item row and names it with its value in the header", () => {
    const drawn = tree({})
    const rows = (drawn.children ?? []).filter((row) => row.name !== "Header")
    expect(rows.every((row) => named(named(row, "GP visits per person, 2025"), "Standard") !== undefined)).toBe(true)
    const label = named(named(named(named(drawn, "Header"), "Cost per visit, £"), "Standard"), "Words")
    expect((label?.props as { text: { chars: string } }).text.chars).toBe("England average 34")
  })

  it("colours only the focus item's bars and draws no bar for a missing value", () => {
    const drawn = tree({
      rows: [
        ["Region", "Visits"],
        ["North", "5.4"],
        ["South", "n/a"],
      ],
      standards: [{ name: "Average", value: "4.6" }],
      focus: "North",
    })
    const bar = (row: string) => named(named(named(drawn, row), "Visits"), "Bar")
    expect(bar("North")).toBeDefined()
    expect(bar("South")).toBeUndefined()
  })

  it("refuses a standard missing for a measure, a value below zero, and a focus that names no item", () => {
    expect(refusal("benchmark-table", { standards: [{ name: "England average", value: "4.6" }] }).message).toMatch(
      /one standard for each of the 2 measures/,
    )
    expect(
      refusal("benchmark-table", {
        rows: [
          ["Region", "Change"],
          ["North", "-2"],
          ["South", "3"],
        ],
        standards: [{ name: "Average", value: "1" }],
        focus: "",
      }).message,
    ).toMatch(/not a value at or above zero/)
    expect(refusal("benchmark-table", { focus: "Wales" }).field).toBe("focus")
  })

  it("notes one item and a fourth measure, and draws them", () => {
    const rows = (items: number, measures: number) => [
      ["Region", ...Array.from({ length: measures }, (_, at) => `Measure ${String(at + 1)}`)],
      ...Array.from({ length: items }, (_, at) => [
        `Region ${String(at + 1)}`,
        ...Array.from({ length: measures }, () => "4"),
      ]),
    ]
    const props = (items: number, measures: number) => ({
      rows: rows(items, measures),
      standards: Array.from({ length: measures }, () => ({ name: "Target", value: "5" })),
      focus: "",
    })
    expect(pastLimit("benchmark-table", props(2, 3))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("benchmark-table", props(1, 1))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 1 item makes a thin/)],
      problems: [],
    })
    for (const measures of [4, 11])
      expect(pastLimit("benchmark-table", props(4, measures))).toEqual({
        notes: [expect.stringMatching(/^rows block-count: \d+ measures are more than the 3/)],
        problems: [],
      })
    expect(refusal("benchmark-table", props(14, 1)).field).toBe("box")
    expect(refusal("benchmark-table", { rows: [["Region"], ["North"]], focus: "" }).message).toMatch(
      /at least one measure/,
    )
  })
})
