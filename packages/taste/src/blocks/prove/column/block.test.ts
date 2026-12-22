import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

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
  })

  it("draws a column that dwarfs the rest at its true height, never breaking the axis by itself", () => {
    const shares = [
      ["HelloFresh", 58],
      ["Marley Spoon", 14],
      ["Gousto", 13],
      ["Kochzauber", 9],
      ["Other", 6],
    ] as const
    const chart = drawn("column", { rows: shares, suffix: "%" })
    const top = chart.at("Column: HelloFresh").h
    shares.forEach(([name, value]) => {
      expect(chart.has(`Axis break: ${name}`)).toBe(false)
      expect(chart.at(`Column: ${name}`).h).toBeCloseTo((top * value) / 58)
    })
    expect(chart.problems()).toEqual([])
  })

  it("draws a grouped chart's first series in the same blue as a single chart's lit column", () => {
    const grouped = drawn("column", { variant: "grouped" })
    expect(grouped.fill("Segment: Actual in North")).toEqual(drawn("column", {}).fill("Column: Q4 26"))
    expect(grouped.opacity("Segment: Actual in North")).toBeUndefined()
  })

  it("checks a claimed change against the data, prints words with the computed figure, and refuses a wrong one", () => {
    expect(drawn("column", { rows: revenue, change: "CAGR" }).text("Change").chars).toBe("CAGR 19%")
    expect(drawn("column", { rows: revenue, change: "Growth" }).text("Change").chars).toBe("Growth +68%")
    expect(drawn("column", { rows: revenue, change: "+68%" }).text("Change").chars).toBe("+68%")
    expect(() => drawn("column", { rows: revenue, change: "+50%" })).toThrow(
      /column: change says "\+50%" but the data run from 31 to 52: \+68%, CAGR 19%/,
    )
    expect(() => drawn("column", { rows: revenue, change: "−68%" })).toThrow(/column: change says "−68%"/)
  })

  it("binds a CAGR figure to the CAGR, counts only the periods with values, and reads years in words as words", () => {
    const change = (rows: readonly (readonly unknown[])[], words: string) =>
      drawn("column", { rows, change: words }).text("Change").chars
    expect(() => drawn("column", { rows: revenue, change: "CAGR 68%" })).toThrow(/column: change says "CAGR 68%"/)
    expect(() => drawn("column", { rows: revenue, change: "+19%" })).toThrow(/column: change says "\+19%"/)
    expect(change(revenue, "+19% a year")).toBe("+19% a year")
    expect(change(revenue, "+68%, CAGR 19%")).toBe("+68%, CAGR 19%")
    expect(change(revenue, "Growth since 2021")).toBe("Growth since 2021 +68%")
    expect(change(revenue, "FY24 +68%")).toBe("FY24 +68%")
    const gap = [
      ["2020", null],
      ["2021", 100],
      ["2022", 110],
      ["2023", 121],
    ] as const
    expect(change(gap, "CAGR")).toBe("CAGR 10%")
    expect(change(gap.toReversed(), "CAGR")).toBe("CAGR −9%")
    expect(() =>
      drawn("column", {
        rows: [
          ["2021", 0],
          ["2022", 20],
        ],
        change: "CAGR",
      }),
    ).toThrow(/no CAGR, which needs values above zero at both ends/)
    expect(
      change(
        [
          ["2021", 200],
          ["2022", 195],
        ],
        "Growth",
      ),
    ).toBe("Growth −3%")
  })

  it("reads a change in shares as points, and a relative change only when it says %", () => {
    const shares = [
      ["2021", 12.5],
      ["2024", 15.7],
    ]
    const words = (props: object) =>
      drawn("column", props)
        .text("Change")
        .chars.replace(/\u00a0/gu, " ")
    expect(words({ rows: shares, suffix: "%", change: "Up" })).toBe("Up +3.2 pts")
    expect(words({ rows: shares, suffix: "%", change: "+3.2 pts" })).toBe("+3.2 pts")
    expect(() => drawn("column", { rows: shares, suffix: "%", change: "+3.2%" })).toThrow(
      /column: change says "\+3.2%"/,
    )
  })

  it("notes a change bracket it cannot place and draws the columns without it", () => {
    expect(notesOf(() => drawn("column", {}))).toEqual([])
    for (const [props, words] of [
      [{ variant: "grouped", change: "+5%" }, "only on the single variant"],
      [{ rows: [["2024", 52]], change: "Growth" }, "needs two columns with values"],
    ] as const) {
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("column", props)))).toEqual([
        { field: "change", code: "block-form", note: expect.stringContaining(words) },
      ])
      expect(chart!.has("Change bracket")).toBe(false)
      expect(chart!.problems()).toEqual([])
    }
  })
})
