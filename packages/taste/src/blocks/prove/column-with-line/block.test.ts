import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { accent, type Box, bottom, centre, drawn, middle, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

const revenue = [412, 455, 398, 486, 571, 634, 702, 768]
const margin = [14.2, 15.1, 9.8, 13.6, 16.0, 17.4, 18.1, 18.9]
const years = ["2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"]

type Spot = { readonly x: number; readonly y: number }

function pointsOf(chart: ReturnType<typeof drawn>): readonly (readonly Spot[])[] {
  const area = chart.at("Line")
  const { d } = doom.propOf(chart.node("Line")!, "geometry") as { d: string }
  return d
    .split("M")
    .filter((run) => run.trim() !== "")
    .map((run) =>
      [...run.matchAll(/(-?[\d.e-]+) (-?[\d.e-]+)/g)].map(([, x, y]) => ({
        x: area.x + Number(x) * area.w,
        y: area.y + Number(y) * area.h,
      })),
    )
}

function inkOf(chart: ReturnType<typeof drawn>, layer: string): Box {
  const box = chart.at(layer)
  const { t = 0, r = 0, b = 0, l = 0 } = (chart.text(layer).padding ?? {}) as Partial<Record<string, number>>
  return { x: box.x + l, y: box.y + t, w: box.w - l - r, h: box.h - t - b }
}

const crosses = (from: Spot, to: Spot, box: Box) =>
  Array.from({ length: 101 }, (_, step) => step / 100).some((at) => {
    const x = from.x + (to.x - from.x) * at
    const y = from.y + (to.y - from.y) * at
    return x > box.x && x < right(box) && y > box.y && y < bottom(box)
  })

describe("the column with line block", () => {
  it("draws a column per period from the zero line in the accent, each labelled above, with no value axis", () => {
    const chart = drawn("column-with-line", {})
    const zero = chart.at("Zero line")
    const scale = chart.at("Column: 2025").h / 768
    expect(years.toSorted((a, b) => chart.at(`Column: ${a}`).x - chart.at(`Column: ${b}`).x)).toEqual(years)
    revenue.forEach((value, i) => {
      const at = years[i]!
      const column = chart.at(`Column: ${at}`)
      expect(column.h).toBeCloseTo(value * scale)
      expect(bottom(column)).toBeCloseTo(zero.y)
      expect(chart.fill(`Column: ${at}`)).toEqual(accent)
      expect(chart.text(`Value: ${at}`).chars).toBe(String(value))
      expect(bottom(chart.at(`Value: ${at}`))).toBeCloseTo(column.y)
      expect(centre(chart.at(`Name: ${at}`))).toBeCloseTo(centre(column))
    })
    expect(chart.has("Tick 1")).toBe(false)
    expect(chart.has("Gridline 2")).toBe(false)
    expect(chart.problems()).toEqual([])
  })

  it("draws the line 3 px in the text colour on its own scale, each point over its column and above every column label", () => {
    const chart = drawn("column-with-line", {})
    expect(doom.propOf(chart.node("Line")!, "strokes")).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(doom.propOf(chart.node("Line")!, "stroke")).toMatchObject({ weight: 3 })
    const [points] = pointsOf(chart)
    expect(points).toHaveLength(8)
    points!.forEach(({ x }, i) => expect(x).toBeCloseTo(centre(chart.at(`Column: ${years[i]!}`))))
    const lowestLabel = Math.min(...years.map((year) => chart.at(`Value: ${year}`).y))
    for (const { y } of points!) expect(y).toBeLessThan(lowestLabel)
    const low = points![2]!.y
    const high = points![7]!.y
    margin.forEach((value, i) => expect((low - points![i]!.y) / (low - high)).toBeCloseTo((value - 9.8) / 9.1))
  })

  it("labels the line at its first, last, highest and lowest points only, each on the side the line leaves open", () => {
    const chart = drawn("column-with-line", {})
    const labelled = years.filter((year) => chart.has(`Point: ${year}`))
    expect(labelled).toEqual(["2018", "2020", "2025"])
    expect(labelled.map((at) => chart.text(`Point: ${at}`).chars)).toEqual(["14.2%", "9.8%", "18.9%"])
    const [points] = pointsOf(chart)
    expect(chart.at("Point: 2018").y).toBeCloseTo(points![0]!.y)
    expect(chart.at("Point: 2020").y).toBeCloseTo(points![2]!.y)
    expect(bottom(chart.at("Point: 2025"))).toBeCloseTo(points![7]!.y)
    for (const at of labelled)
      points!.slice(1).forEach((to, i) => expect(crosses(points![i]!, to, inkOf(chart, `Point: ${at}`))).toBe(false))
  })

  it("names both series at the right end, the columns beside the last column and the line level with its last point, with no leader", () => {
    const chart = drawn("column-with-line", {})
    const area = chart.at("Line")
    const [points] = pointsOf(chart)
    expect(chart.text("Columns label").chars).toBe("Revenue, $M")
    expect(chart.text("Line label").chars).toBe("Operating margin, %")
    for (const label of ["Columns label", "Line label"]) expect(chart.at(label).x).toBeCloseTo(right(area))
    expect(chart.has("Line label guide")).toBe(false)
    expect(middle(chart.at("Columns label"))).toBeCloseTo(middle(chart.at("Column: 2025")))
    expect(middle(chart.at("Line label"))).toBeCloseTo(points![7]!.y)
  })

  it("draws a negative column down from the zero line and leaves a missing period empty, breaking the line, with the note", () => {
    const chart = drawn("column-with-line", {
      periods: ["2021", "2022", "2023", "2024"],
      columns: [["Net cash flow, $B", [12, -8, null, 20]]],
      line: [["Return on capital, %", [6.1, 4.2, null, 7.5]]],
      note: "2023: no audited figures",
    })
    const zero = chart.at("Zero line")
    expect(chart.at("Column: 2022").y).toBeCloseTo(zero.y)
    expect(chart.at("Value: 2022").y).toBeCloseTo(bottom(chart.at("Column: 2022")))
    expect(bottom(chart.at("Name: 2022"))).toBeCloseTo(zero.y)
    expect(chart.has("Column: 2023")).toBe(false)
    expect(chart.has("Value: 2023")).toBe(false)
    expect(chart.text("Name: 2023").chars).toBe("2023")
    const runs = pointsOf(chart)
    expect(runs.map((run) => run.length)).toEqual([2, 1])
    expect(runs[1]![0]!.x).toBeCloseTo(centre(chart.at("Column: 2024")))
    expect(chart.text("Note").chars.replace("\u00a0", " ")).toBe("2023: no audited figures")
    expect(chart.problems()).toEqual([])
  })

  it("refuses one period, a second line and a series of another length", () => {
    expect(() => drawn("column-with-line", { periods: ["2025"] })).toThrow(
      /column-with-line: periods must be a list of 2 to 60 different periods/,
    )
    expect(() =>
      drawn("column-with-line", {
        line: [
          ["Margin, %", margin],
          ["Growth, %", margin],
        ],
      }),
    ).toThrow(/column-with-line: line must be a list of 1 \[name, values\] series/)
    expect(() => drawn("column-with-line", { columns: [["Revenue, $M", [1, 2, 3]]] })).toThrow(
      /column-with-line: give each series one value per period, 8 values/,
    )
  })

  it("notes two periods, more than twenty and a gap without a note, and draws what fits", () => {
    const run = (count: number) => ({
      periods: Array.from({ length: count }, (_, at) => String(1990 + at)),
      columns: [["Revenue, $M", Array.from({ length: count }, (_, at) => 400 + at * 9)]],
      line: [["Margin, %", Array.from({ length: count }, (_, at) => 10 + (at % 7))]],
    })
    const noted = (props: object) => {
      let chart: ReturnType<typeof drawn> | undefined
      const notes = notesOf(() => (chart = drawn("column-with-line", props)))
      expect(chart!.problems()).toEqual([])
      return notes
    }
    expect(noted({})).toEqual([])
    expect(noted(run(2))).toEqual([
      { field: "periods", code: "block-count", note: expect.stringContaining("2 periods are fewer than the 3") },
    ])
    expect(noted(run(21))).toEqual([
      { field: "periods", code: "block-count", note: expect.stringContaining("21 periods are more than the 20") },
    ])
    expect(() => drawn("column-with-line", run(40))).toThrow(/overlaps/)
    expect(noted({ line: [["Margin, %", margin.map((value, i) => (i === 3 ? null : value))]] })).toEqual([
      { field: "note", code: "block-form", note: expect.stringContaining("Say in note why the value is missing") },
    ])
  })
})
