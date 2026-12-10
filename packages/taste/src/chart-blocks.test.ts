import { describe, expect, it } from "vitest"

import { accent, bold, bottom, centre, drawn, middle, right } from "./testing/drawn-chart.js"

const markets = ["Germany", "France", "United Kingdom", "Spain", "Italy", "Other"]

const downward = (chart: ReturnType<typeof drawn>, names: readonly string[]) =>
  names.toSorted((a, b) => middle(chart.at(`Name: ${a}`)) - middle(chart.at(`Name: ${b}`)))

describe("the bar block", () => {
  it("ranks the bars largest first with Other last, each from the zero line in proportion", () => {
    const chart = drawn("bar", {})
    expect(downward(chart, markets)).toEqual(markets)
    expect(markets.map((name) => chart.text(`Name: ${name}`).chars)).toEqual(markets)
    const zero = chart.at("Zero line")
    const widths = [412, 268, 231, 164, 120, 96]
    widths.forEach((value, i) => {
      const bar = chart.at(`Bar: ${markets[i]!}`)
      expect(bar.x).toBeCloseTo(right(zero))
      expect(bar.w).toBeCloseTo((chart.at("Bar: Germany").w * value) / 412)
      expect(middle(chart.at(`Name: ${markets[i]!}`))).toBeCloseTo(middle(bar))
    })
    expect(chart.problems()).toEqual([])
  })

  it("right-aligns every name to one edge just before the zero line", () => {
    const chart = drawn("bar", {})
    const edges = markets.map((name) => right(chart.at(`Name: ${name}`)))
    expect(new Set(edges.map(Math.round)).size).toBe(1)
    expect(edges[0]).toBeCloseTo(right(chart.at("Zero line")))
    expect(chart.text("Name: Germany").paras[0]).toMatchObject({ align: "right" })
  })

  it("paints the focus bar in the accent with a bold value and mutes the rest", () => {
    const chart = drawn("bar", { focus: "France" })
    expect(chart.fill("Bar: France")).toEqual(accent)
    expect(bold(chart.text("Value: France"))).toBe(true)
    expect(chart.fill("Bar: Germany")).toEqual({ kind: "solid", color: { var: "text" } })
    expect(chart.opacity("Bar: Germany")).toBe(0.2)
    expect(bold(chart.text("Value: Germany"))).toBe(false)
  })

  it("paints every bar in the accent when there is no single point", () => {
    const chart = drawn("bar", { focus: "" })
    for (const name of markets) {
      expect(chart.fill(`Bar: ${name}`)).toEqual(accent)
      expect(chart.opacity(`Bar: ${name}`)).toBeUndefined()
    }
  })

  it("puts each value just past its bar's end, and the longest one ends at the frame", () => {
    const chart = drawn("bar", {})
    for (const name of markets) {
      const value = chart.at(`Value: ${name}`)
      expect(value.x).toBeCloseTo(right(chart.at(`Bar: ${name}`)))
      expect(middle(value)).toBeCloseTo(middle(chart.at(`Bar: ${name}`)))
    }
    expect(right(chart.at("Value: Germany"))).toBeCloseTo(chart.plot().w)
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
    expect(["Search", "Alerts", "Reports"].map((name) => chart.text(`Value: ${name}`).chars)).toEqual([
      "12.50%",
      "4.25%",
      "−3.00%",
    ])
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
    const loss = chart.at("Bar: Wholesale")
    expect(right(loss)).toBeCloseTo(zero)
    expect(loss.w).toBeCloseTo((chart.at("Bar: Retail").w * 80) / 120)
    expect(chart.at("Name: Wholesale").x).toBeCloseTo(zero)
    expect(chart.text("Name: Wholesale").paras[0]?.align ?? "left").toBe("left")
    expect(right(chart.at("Value: Wholesale"))).toBeCloseTo(loss.x)
    expect(chart.at("Value: Wholesale").x).toBeGreaterThanOrEqual(0)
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
    expect(chart.has("Bar: Malta")).toBe(false)
    expect(chart.has("Bar: Cyprus")).toBe(false)
    expect(chart.text("Value: Malta").chars).toBe("0")
    expect(chart.text("Value: Cyprus").chars).toBe("No data")
    expect(chart.text("Value: Cyprus").spans).toEqual([{ end: 7, color: { var: "text2" } }])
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
    const name = chart.at(`Name: ${long}`)
    expect(name.w).toBeLessThanOrEqual((chart.plot().w * 2) / 5 + 1e-9)
    expect(name.h).toBeGreaterThan(chart.at("Name: Asia Pacific").h)
    expect(chart.text(`Name: ${long}`)).toMatchObject({ wrap: "words" })
    expect(right(name)).toBeCloseTo(right(chart.at("Zero line")))
    expect(chart.problems()).toEqual([])
  })

  it("keeps the rows in the given order when asked", () => {
    const chart = drawn("bar", { order: "given" })
    expect(downward(chart, markets).slice(0, 3)).toEqual(["France", "Germany", "Spain"])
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
    const quarters = ["Q1 25", "Q2 25", "Q3 25", "Q4 25", "Q1 26", "Q2 26", "Q3 26", "Q4 26"]
    expect(quarters.toSorted((a, b) => centre(chart.at(`Name: ${a}`)) - centre(chart.at(`Name: ${b}`)))).toEqual(
      quarters,
    )
    heights.forEach((value, i) => {
      const at = quarters[i]!
      const column = chart.at(`Column: ${at}`)
      expect(bottom(column)).toBeCloseTo(zero.y)
      expect(column.h).toBeCloseTo((chart.at("Column: Q4 26").h * value) / 59)
      expect(centre(chart.at(`Value: ${at}`))).toBeCloseTo(centre(column))
      expect(bottom(chart.at(`Value: ${at}`))).toBeCloseTo(column.y)
      expect(centre(chart.at(`Name: ${at}`))).toBeCloseTo(centre(column))
      expect(chart.at(`Name: ${at}`).y).toBeCloseTo(zero.y)
    })
    expect(chart.at("Value: Q4 26").y).toBeCloseTo(0)
    expect(chart.fill("Column: Q4 26")).toEqual(accent)
    expect(bold(chart.text("Value: Q4 26"))).toBe(true)
    expect(chart.opacity("Column: Q1 25")).toBe(0.2)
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
    const loss = chart.at("Column: 2025")
    expect(loss.y).toBeCloseTo(zero.y)
    expect(chart.at("Value: 2025").y).toBeCloseTo(bottom(loss))
    expect(bottom(chart.at("Name: 2025"))).toBeCloseTo(zero.y)
    expect(bottom(chart.at("Value: 2025"))).toBeLessThanOrEqual(chart.plot().h + 1e-9)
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
    expect(chart.text("Name: First half 2024")).toMatchObject({ wrap: "words", paras: [{ align: "center" }] })
    expect(chart.problems()).toEqual([])
  })
})

it("draws a bar that dwarfs the rest at its true length, never breaking the axis by itself", () => {
  const shares = [
    ["HelloFresh", 58],
    ["Marley Spoon", 14],
    ["Gousto", 13],
    ["Kochzauber", 9],
    ["Other", 6],
  ] as const
  const chart = drawn("bar", { rows: shares, suffix: "%" })
  const top = chart.at("Bar: HelloFresh").w
  shares.forEach(([name, value]) => {
    expect(chart.has(`Axis break: ${name}`)).toBe(false)
    expect(chart.at(`Bar: ${name}`).w).toBeCloseTo((top * value) / 58)
  })
  expect(chart.problems()).toEqual([])
})
