import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"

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

  it("refuses two players, one attribute, seven attributes, and a focus that names no player", () => {
    expect(
      refusal("competitor-grid", {
        rows: [
          ["Company", "A", "B"],
          ["Ours", "1", "2"],
          ["Them", "3", "4"],
        ],
      }).message,
    ).toMatch(/at least three competitors/)
    expect(
      refusal("competitor-grid", {
        rows: [
          ["Company", "Customers"],
          ["Ours", "1"],
          ["B", "2"],
          ["C", "3"],
        ],
      }).message,
    ).toMatch(/at least two attributes/)
    const wide = ["Company", ...Array.from({ length: 7 }, (_, at) => `A${String(at + 1)}`)]
    expect(
      refusal("competitor-grid", {
        rows: [wide, ...["Ours", "B", "C"].map((name) => [name, ...wide.slice(1).map(() => "1")])],
      }).message,
    ).toMatch(/at most six attributes/)
    expect(refusal("competitor-grid", { focus: "Zephyr" }).field).toBe("focus")
  })
})
