import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "./index.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const estimate = doom.measureWith({})
const right = (box: Box) => box.x + box.w
const bottom = (box: Box) => box.y + box.h
const middle = (box: Box) => box.y + box.h / 2
const centre = (box: Box) => box.x + box.w / 2

function drawn(name: string, props: object, style = "consulting") {
  const { theme } = styles.find(({ id }) => id === style)!
  const { size } = formats[0]!
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block(name, props, { theme, size })] }],
  })
  const slide = grown.slides[0]!
  const boxes = doom.solveLayout(grown.doom, slide, estimate)
  const plot = grown.ids.Plot!
  const node = (layer: string) => grown.doom.nodes.get(grown.ids[layer]!)
  return {
    has: (layer: string) => grown.ids[layer] !== undefined,
    at: (layer: string): Box => boxes.get(grown.ids[layer]!)!,
    plot: () => boxes.get(plot)!,
    text: (layer: string) => doom.propOf(node(layer)!, "text")!,
    fill: (layer: string) => doom.propOf(node(layer)!, "fills")?.[0],
    opacity: (layer: string) => doom.propOf(node(layer)!, "opacity"),
    problems: () => doom.layoutProblems(grown.doom, [slide], estimate, problemRules),
  }
}

const bold = (text: doom.Text) => text.spans.some((span) => span.bold === true)
const accent = { kind: "solid", color: { var: "accent1" } }

describe("the bar block", () => {
  it("ranks the bars largest first with Other last, each from the zero line in proportion", () => {
    const chart = drawn("bar", {})
    const names = [1, 2, 3, 4, 5, 6].map((at) => chart.text(`Name ${String(at)}`).chars)
    expect(names).toEqual(["Germany", "France", "United Kingdom", "Spain", "Italy", "Other"])
    const zero = chart.at("Zero line")
    const widths = [412, 268, 231, 164, 120, 96]
    widths.forEach((value, i) => {
      const bar = chart.at(`Bar ${String(i + 1)}`)
      expect(bar.x).toBeCloseTo(right(zero))
      expect(bar.w).toBeCloseTo((chart.at("Bar 1").w * value) / 412)
      expect(middle(chart.at(`Name ${String(i + 1)}`))).toBeCloseTo(middle(bar))
    })
    expect(chart.problems()).toEqual([])
  })

  it("right-aligns every name to one edge just before the zero line", () => {
    const chart = drawn("bar", {})
    const edges = [1, 2, 3, 4, 5, 6].map((at) => right(chart.at(`Name ${String(at)}`)))
    expect(new Set(edges.map(Math.round)).size).toBe(1)
    expect(edges[0]).toBeCloseTo(right(chart.at("Zero line")))
    expect(chart.text("Name 1").paras[0]).toMatchObject({ align: "right" })
  })

  it("paints the focus bar in the accent with a bold value and mutes the rest", () => {
    const chart = drawn("bar", { focus: "France" })
    expect(chart.fill("Bar 2")).toEqual(accent)
    expect(bold(chart.text("Value 2"))).toBe(true)
    expect(chart.fill("Bar 1")).toEqual({ kind: "solid", color: { var: "text" } })
    expect(chart.opacity("Bar 1")).toBe(0.2)
    expect(bold(chart.text("Value 1"))).toBe(false)
  })

  it("paints every bar in the accent when there is no single point", () => {
    const chart = drawn("bar", { focus: "" })
    for (const at of [1, 2, 3, 4, 5, 6]) {
      expect(chart.fill(`Bar ${String(at)}`)).toEqual(accent)
      expect(chart.opacity(`Bar ${String(at)}`)).toBeUndefined()
    }
  })

  it("puts each value just past its bar's end, and the longest one ends at the frame", () => {
    const chart = drawn("bar", {})
    for (const at of [1, 2, 3, 4, 5, 6]) {
      const value = chart.at(`Value ${String(at)}`)
      expect(value.x).toBeCloseTo(right(chart.at(`Bar ${String(at)}`)))
      expect(middle(value)).toBeCloseTo(middle(chart.at(`Bar ${String(at)}`)))
    }
    expect(right(chart.at("Value 1"))).toBeCloseTo(chart.plot().w)
  })

  it("prints every value at one precision with a true minus sign and the suffix", () => {
    const chart = drawn("bar", {
      rows: [
        ["Search", 12.5],
        ["Reports", -3],
        ["Alerts", 4.25],
      ],
      focus: "",
      suffix: "%",
    })
    expect([1, 2, 3].map((at) => chart.text(`Value ${String(at)}`).chars)).toEqual(["12.50%", "4.25%", "−3.00%"])
  })

  it("draws a loss left from the zero line, its name on the other side and its value past its end", () => {
    const chart = drawn("bar", {
      rows: [
        ["Retail", 120],
        ["Wholesale", -80],
      ],
      focus: "Wholesale",
    })
    const zero = right(chart.at("Zero line"))
    const loss = chart.at("Bar 2")
    expect(right(loss)).toBeCloseTo(zero)
    expect(loss.w).toBeCloseTo((chart.at("Bar 1").w * 80) / 120)
    expect(chart.at("Name 2").x).toBeCloseTo(zero)
    expect(chart.text("Name 2").paras[0]?.align ?? "left").toBe("left")
    expect(right(chart.at("Value 2"))).toBeCloseTo(loss.x)
    expect(chart.at("Value 2").x).toBeGreaterThanOrEqual(0)
    expect(chart.problems()).toEqual([])
  })

  it("draws no length for zero or a missing value, and labels them apart", () => {
    const chart = drawn("bar", {
      rows: [
        ["Germany", 412],
        ["Malta", 0],
        ["Cyprus", null],
      ],
    })
    expect(chart.has("Bar 2")).toBe(false)
    expect(chart.has("Bar 3")).toBe(false)
    expect(chart.text("Value 2").chars).toBe("0")
    expect(chart.text("Value 3").chars).toBe("No data")
    expect(chart.text("Value 3").spans).toEqual([{ end: 7, color: { var: "text2" } }])
    expect(chart.problems()).toEqual([])
  })

  it("wraps a long name between words inside a name column at most 40% of the chart", () => {
    const long = "North America and the wider Caribbean region"
    const chart = drawn("bar", {
      rows: [
        [long, 940],
        ["Asia Pacific", 377],
      ],
      focus: "",
    })
    const name = chart.at("Name 1")
    expect(name.w).toBeLessThanOrEqual((chart.plot().w * 2) / 5 + 1e-9)
    expect(name.h).toBeGreaterThan(chart.at("Name 2").h)
    expect(chart.text("Name 1")).toMatchObject({ wrap: "words" })
    expect(right(name)).toBeCloseTo(right(chart.at("Zero line")))
    expect(chart.problems()).toEqual([])
  })

  it("keeps the rows in the given order when asked", () => {
    const chart = drawn("bar", { order: "given" })
    expect([1, 2, 3].map((at) => chart.text(`Name ${String(at)}`).chars)).toEqual(["France", "Germany", "Spain"])
  })

  it("refuses a focus that is not a row, rows with the same name, and rows that are not pairs", () => {
    expect(() => drawn("bar", { focus: "Japan" })).toThrow(/bar: focus must be "" or one of "France", "Germany"/)
    for (const rows of [
      [
        ["Spain", 1],
        ["Spain", 2],
      ],
      [["Spain"]],
      [],
      [["Spain", "12"]],
      [["", 3]],
    ])
      expect(() => drawn("bar", { rows, focus: "" })).toThrow(/bar: rows must be a list of \[name, value\] rows/)
  })
})

describe("a chart's header", () => {
  it("states the finding in bold over a muted subtitle that names the scope, period and unit", () => {
    for (const [name, title, subtitle] of [
      ["bar", "Germany brings in the most revenue", "Group revenue by market, Europe, FY26, $M"],
      ["column", "Revenue rose every quarter to $59M in Q4 26", "Group revenue by quarter, Q1 25–Q4 26, $M"],
    ] as const) {
      const chart = drawn(name, {})
      expect(chart.text("Title")).toMatchObject({ chars: title, spans: [{ bold: true }] })
      expect(chart.text("Subtitle")).toMatchObject({ chars: subtitle, spans: [{ color: { var: "text2" } }] })
      expect(chart.at("Subtitle").y).toBeCloseTo(chart.at("Title").y + chart.at("Title").h)
    }
  })

  it("leaves out an empty title or subtitle", () => {
    const untitled = drawn("bar", { title: "" })
    expect([untitled.has("Title"), untitled.has("Subtitle")]).toEqual([false, true])
    expect(drawn("bar", { subtitle: "" }).has("Subtitle")).toBe(false)
  })
})

describe("the column block", () => {
  it("keeps periods in order, each column on the zero line in proportion, its value above and name below", () => {
    const chart = drawn("column", {})
    const zero = chart.at("Zero line")
    const heights = [38, 41, 43, 46, 48, 52, 55, 59]
    heights.forEach((value, i) => {
      const at = String(i + 1)
      const column = chart.at(`Column ${at}`)
      expect(bottom(column)).toBeCloseTo(zero.y)
      expect(column.h).toBeCloseTo((chart.at("Column 8").h * value) / 59)
      expect(centre(chart.at(`Value ${at}`))).toBeCloseTo(centre(column))
      expect(bottom(chart.at(`Value ${at}`))).toBeCloseTo(column.y)
      expect(centre(chart.at(`Name ${at}`))).toBeCloseTo(centre(column))
      expect(chart.at(`Name ${at}`).y).toBeCloseTo(zero.y)
    })
    expect(chart.at("Value 8").y).toBeCloseTo(0)
    expect(chart.fill("Column 8")).toEqual(accent)
    expect(bold(chart.text("Value 8"))).toBe(true)
    expect(chart.opacity("Column 1")).toBe(0.2)
    expect(chart.problems()).toEqual([])
  })

  it("hangs a negative column below zero, with its value under its end and its name above the line", () => {
    const chart = drawn("column", {
      rows: [
        ["2024", 46],
        ["2025", -30],
        ["2026", 25],
      ],
      focus: "2025",
    })
    const zero = chart.at("Zero line")
    const loss = chart.at("Column 2")
    expect(loss.y).toBeCloseTo(zero.y)
    expect(chart.at("Value 2").y).toBeCloseTo(bottom(loss))
    expect(bottom(chart.at("Name 2"))).toBeCloseTo(zero.y)
    expect(bottom(chart.at("Value 2"))).toBeLessThanOrEqual(chart.plot().h + 1e-9)
    expect(chart.problems()).toEqual([])
  })

  it("wraps a long period name between words only", () => {
    const chart = drawn("column", {
      rows: [
        ["First half 2024", 230],
        ["Second half 2024", 377],
        ["First half 2025", 503],
        ["Second half 2025E", 618],
      ],
      focus: "",
    })
    expect(chart.text("Name 1")).toMatchObject({ wrap: "words", paras: [{ align: "center" }] })
    expect(chart.problems()).toEqual([])
  })
})
