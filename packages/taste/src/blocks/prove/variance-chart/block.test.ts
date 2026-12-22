import { describe, expect, it } from "vitest"

import { bottom, drawn, middle, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

const markets = ["Germany", "Nordics", "France", "Benelux", "Spain", "Italy", "United Kingdom"]
const gaps = [8.2, 5.1, 2.6, 0.9, -1.8, -4.3, -9.6]
const good = { kind: "solid", color: { var: "positive" } }
const bad = { kind: "solid", color: { var: "negative" } }

const downward = (chart: ReturnType<typeof drawn>, names: readonly string[]) =>
  names.toSorted((a, b) => middle(chart.at(`Name: ${a}`)) - middle(chart.at(`Name: ${b}`)))

describe("the variance chart block", () => {
  it("grows every bar from one zero line, right for a gain and left for a shortfall, in proportion", () => {
    const chart = drawn("variance-chart", {})
    const zero = chart.at("Zero line")
    const unit = chart.at("Bar: Germany").w / 8.2
    markets.forEach((market, i) => {
      const bar = chart.at(`Bar: ${market}`)
      expect(bar.w).toBeCloseTo(Math.abs(gaps[i]!) * unit)
      if (gaps[i]! > 0) expect(bar.x).toBeCloseTo(right(zero))
      else expect(right(bar)).toBeCloseTo(right(zero))
    })
    expect(chart.problems()).toEqual([])
  })

  it("sorts the items by gap, largest absolute gap first, and keeps the given order when asked", () => {
    const chart = drawn("variance-chart", {
      rows: [
        ["Italy", -4.3],
        ["Germany", 8.2],
        ["Spain", -1.8],
      ],
    })
    expect(downward(chart, ["Italy", "Germany", "Spain"])).toEqual(["Germany", "Italy", "Spain"])
    const given = drawn("variance-chart", {
      rows: [
        ["Q1", -4.3],
        ["Q2", 8.2],
        ["Q3", -1.8],
      ],
      order: "given",
    })
    expect(downward(given, ["Q1", "Q2", "Q3"])).toEqual(["Q1", "Q2", "Q3"])
  })

  it("signs every gap and prints it outside the bar's end on the side of the change", () => {
    const chart = drawn("variance-chart", {})
    expect(markets.map((market) => chart.text(`Value: ${market}`).chars)).toEqual([
      "+8.2",
      "+5.1",
      "+2.6",
      "+0.9",
      "−1.8",
      "−4.3",
      "−9.6",
    ])
    expect(chart.at("Value: Germany").x).toBeCloseTo(right(chart.at("Bar: Germany")))
    expect(right(chart.at("Value: United Kingdom"))).toBeCloseTo(chart.at("Bar: United Kingdom").x)
    expect(middle(chart.at("Value: Italy"))).toBeCloseTo(middle(chart.at("Bar: Italy")))
  })

  it("colours each bar by its effect on the result, so a rise in a cost is bad", () => {
    const revenue = drawn("variance-chart", {})
    expect(revenue.fill("Bar: Germany")).toEqual(good)
    expect(revenue.fill("Bar: Italy")).toEqual(bad)
    const costs = drawn("variance-chart", { better: "lower" })
    expect(costs.fill("Bar: Germany")).toEqual(bad)
    expect(costs.fill("Bar: Italy")).toEqual(good)
    expect(costs.text("Value: Germany").chars).toBe("+8.2")
  })

  it("names every item in its own column, level with its bar and clear of the bars on both sides of zero", () => {
    const chart = drawn("variance-chart", {
      rows: [
        ["Germany", 8.2],
        ["Central and Eastern European markets", -9.6],
        ["Spain", -1.8],
      ],
    })
    const long = chart.at("Name: Central and Eastern European markets")
    expect(chart.text("Name: Central and Eastern European markets").paras[0]).toMatchObject({ align: "right" })
    expect(long.h).toBeGreaterThan(chart.at("Name: Spain").h)
    const [names, plot] = [chart.at("Names"), chart.plot()]
    expect(names.y).toBeCloseTo(plot.y)
    expect(names.h).toBeCloseTo(plot.h)
    for (const market of ["Germany", "Central and Eastern European markets", "Spain"]) {
      const end = names.x + right(chart.at(`Name: ${market}`))
      expect(middle(chart.at(`Name: ${market}`))).toBeCloseTo(middle(chart.at(`Bar: ${market}`)))
      expect(end).toBeLessThan(plot.x + chart.at(`Value: ${market}`).x)
      expect(end).toBeLessThan(plot.x + chart.at(`Bar: ${market}`).x)
    }
    expect(chart.problems()).toEqual([])
  })

  it("prints 0 for no gap and n/a for a missing value at the zero line, with no bar", () => {
    const chart = drawn("variance-chart", {
      rows: [
        ["Germany", 8.2],
        ["Benelux", 0],
        ["Spain", null],
        ["Italy", -4.3],
      ],
    })
    expect(chart.has("Bar: Benelux")).toBe(false)
    expect(chart.has("Bar: Spain")).toBe(false)
    expect(chart.text("Value: Benelux").chars).toBe("0")
    expect(chart.text("Value: Spain").chars).toBe("n/a")
    expect(chart.at("Value: Spain").x).toBeCloseTo(right(chart.at("Zero line")))
    expect(bottom(chart.at("Value: Spain"))).toBeGreaterThan(chart.at("Zero line").y)
  })

  it("notes a single item and draws it, and notes more than thirty before the names collide", () => {
    expect(notesOf(() => drawn("variance-chart", {}))).toEqual([])
    let one: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (one = drawn("variance-chart", { rows: [["Germany", 8.2]] })))).toEqual([
      { field: "rows", code: "block-count", note: expect.stringMatching(/has 1.*KPI block/) },
    ])
    expect(one!.problems()).toEqual([])
    for (const count of [31, 60]) {
      const rows = Array.from({ length: count }, (_, i) => [`Store ${String(i + 1)}`, i - 15])
      expect(notesOf(() => expect(() => drawn("variance-chart", { rows })).toThrow(/px wide .* overlaps/))).toEqual([
        { field: "rows", code: "block-count", note: expect.stringMatching(/^\d+ items are more than the 30.*table/) },
      ])
    }
  })
})
