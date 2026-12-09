import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, right } from "../../../testing/drawn-chart.js"

const muted = { kind: "solid", color: { var: "text" } }
const revenue = [
  ["2021", 31],
  ["2022", 38],
  ["2023", 44],
  ["2024", 52],
]

describe("the column block", () => {
  it("lights the last column when the agent names no focus, and every column for an empty focus", () => {
    const chart = drawn("column", { rows: revenue })
    expect(chart.fill("Column: 2024")).toEqual(accent)
    expect(chart.fill("Column: 2021")).toEqual(muted)
    const every = drawn("column", { rows: revenue, focus: "" })
    for (const [name] of revenue) expect(every.fill(`Column: ${name!}`)).toEqual(accent)
    expect(drawn("column", { rows: revenue, focus: "2022" }).fill("Column: 2022")).toEqual(accent)
    const withOther = drawn("column", {
      rows: [
        ["Retail", 31],
        ["Online", 22],
        ["Other", 9],
      ],
    })
    expect(withOther.fill("Column: Online")).toEqual(accent)
    expect(withOther.fill("Column: Other")).toEqual(muted)
  })

  it("prints the claimed change on a bracket over the columns, clear of the tallest value", () => {
    const chart = drawn("column", { rows: revenue, change: "CAGR 19%" })
    const bracket = chart.at("Change bracket")
    expect(bracket.x).toBeCloseTo(centre(chart.at("Column: 2021")))
    expect(right(bracket)).toBeCloseTo(centre(chart.at("Column: 2024")))
    expect(bottom(bracket)).toBeLessThan(chart.at("Value: 2024").y)
    expect(chart.text("Change").chars).toBe("CAGR 19%")
    expect(bottom(chart.at("Change"))).toBeLessThanOrEqual(bracket.y)
    expect(chart.problems()).toEqual([])
    expect(() => drawn("column", { variant: "grouped", change: "+5%" })).toThrow(
      /column: the change bracket draws on the single variant/,
    )
  })
})
