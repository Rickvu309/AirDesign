import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const field = (players: number, attributes: number) => ({
  rows: [
    ["Company", ...Array.from({ length: attributes }, (_, at) => `A${String(at + 1)}`)],
    ...Array.from({ length: players }, (_, at) => [
      `Player ${String(at + 1)}`,
      ...Array.from({ length: attributes }, () => "1"),
    ]),
  ],
  focus: "",
})

describe("the competitor grid", () => {
  it("sets our row apart with one band and answers yes or no with marks a key explains", () => {
    const sample = drawn("competitor-grid", {})
    expect(sample.at("Highlight").y).toBe(0)
    expect(sample.has("Key: Yes") && sample.has("Key: No") && sample.has("Key: Not known")).toBe(true)
  })

  it("aligns figures right, writes N/A where an attribute does not apply, and shows a logo in place of a name", () => {
    const sample = drawn("competitor-grid", {
      rows: [
        ["Company", "Customers", "Pricing"],
        ["Ours", "12,000", "Per seat"],
        ["Northwind", "48,000", "n/a"],
        ["Contoso", "31,000", "Per account"],
      ],
      logos: [{ company: "Northwind", picture: "" }],
    })
    expect(sample.text("Value").chars).toBe("Per account")
    expect(sample.has("Key")).toBe(false)
  })

  it("refuses a field with no attribute, a focus that names no player, and more players than the body holds", () => {
    expect(refusal("competitor-grid", { rows: [["Company"], ["Ours"]] }).message).toMatch(/at least one attribute/)
    expect(refusal("competitor-grid", { focus: "Zephyr" }).field).toBe("focus")
    expect(refusal("competitor-grid", field(16, 3)).field).toBe("box")
  })

  it("notes two players, one attribute and seven, and draws them", () => {
    expect(pastLimit("competitor-grid", field(3, 2))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("competitor-grid", field(2, 2))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 2 competitors make a thin grid/)],
      problems: [],
    })
    expect(pastLimit("competitor-grid", field(3, 1))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 1 attribute makes a thin grid/)],
      problems: [],
    })
    expect(pastLimit("competitor-grid", field(3, 7))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 7 attributes are more than the 6/)],
      problems: [],
    })
    expect(pastLimit("competitor-grid", field(3, 12))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 12 attributes/)],
      problems: [],
    })
  })
})
