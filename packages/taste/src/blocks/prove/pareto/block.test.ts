import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"

const causes = [
  ["Stock shortage", 38],
  ["Label reprint", 23],
  ["Carrier handoff", 13],
  ["Late packing", 11],
  ["Address check", 9],
  ["Other", 6],
]

describe("the pareto block", () => {
  it.each([
    [1, "**38%** from the top cause"],
    [2, "**61%** from the first 2"],
    [4, "**85%** from the first 4"],
  ])("says the share of the leading causes in words that read for %i", (vital, said) => {
    const chart = drawn("pareto", { causes, vital })
    expect(chart.text("Vital share").chars.replace(/\*/g, "")).toBe(said.replace(/\*/g, ""))
    expect(chart.problems()).toEqual([])
  })

  it("marks the leading causes when every cause counts the same", () => {
    const chart = drawn("pareto", { causes: causes.map(([name]) => [name, 10]) })
    expect(chart.text("Vital share").chars).toBe("50% from the first 3")
    expect(chart.problems()).toEqual([])
  })
})
