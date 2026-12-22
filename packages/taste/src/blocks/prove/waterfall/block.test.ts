import { describe, expect, it } from "vitest"

import { bold, bottom, centre, drawn, middle, right } from "../../../testing/drawn-chart.js"

describe("the waterfall block", () => {
  const steps = [-12, 8, 15, -6, -18, 4, -22, -9, 6]
  const bars = ["Dec 25", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Sep 26"]

  it("floats each step from the running total before it, and stands both totals on the zero line", () => {
    const chart = drawn("waterfall", {})
    const zero = chart.at("Zero line").y
    const scale = chart.at("Bar: Dec 25").h / 86
    expect(bottom(chart.at("Bar: Dec 25"))).toBeCloseTo(zero)
    expect(bottom(chart.at("Bar: Sep 26"))).toBeCloseTo(zero)
    expect(chart.at("Bar: Sep 26").h).toBeCloseTo(52 * scale)
    let level = 86
    steps.forEach((value, i) => {
      const bar = chart.at(`Bar: ${bars[i + 1]!}`)
      expect(bar.h).toBeCloseTo(Math.abs(value) * scale)
      expect(value < 0 ? bar.y : bottom(bar)).toBeCloseTo(zero - level * scale)
      level += value
    })
    expect(chart.text("Value: Sep 26").chars).toBe("52")
    expect(chart.problems()).toEqual([])
  })

  it("colours rises, falls and totals by meaning, signs the steps, bolds the totals and hangs a fall's value below it", () => {
    const chart = drawn("waterfall", {})
    expect(chart.fill("Bar: Dec 25")).toEqual({ kind: "solid", color: { var: "total" } })
    expect(chart.fill("Bar: Jan")).toEqual({ kind: "solid", color: { var: "negative" } })
    expect(chart.fill("Bar: Feb")).toEqual({ kind: "solid", color: { var: "positive" } })
    expect(["Dec 25", "Jan", "Feb"].map((name) => chart.text(`Value: ${name}`).chars)).toEqual(["86", "−12", "+8"])
    expect(bold(chart.text("Value: Dec 25"))).toBe(true)
    expect(bold(chart.text("Value: Jan"))).toBe(false)
    expect(chart.at("Value: Jan").y).toBeCloseTo(bottom(chart.at("Bar: Jan")))
    expect(bottom(chart.at("Value: Feb"))).toBeCloseTo(chart.at("Bar: Feb").y)
  })

  it("joins each bar to the next with a step line at the running total, from edge to edge", () => {
    const chart = drawn("waterfall", {})
    expect(bars.toSorted((a, b) => chart.at(`Name: ${a}`).x - chart.at(`Name: ${b}`).x)).toEqual(bars)
    for (let i = 1; i <= 10; i += 1) {
      const step = chart.at(`Step line: ${bars[i - 1]!} to ${bars[i]!}`)
      const [before, after] = [chart.at(`Bar: ${bars[i - 1]!}`), chart.at(`Bar: ${bars[i]!}`)]
      expect(step.x).toBeCloseTo(right(before))
      expect(right(step)).toBeCloseTo(after.x)
      const level = i === 1 || steps[i - 2]! > 0 ? before.y : bottom(before)
      expect(middle(step)).toBeCloseTo(level)
    }
  })

  it("keeps a zero step's slot with its label and no bar, and refuses a step with no number", () => {
    const chart = drawn("waterfall", {
      steps: [
        ["Price", 30],
        ["Mix", 0],
        ["Costs", -45],
      ],
    })
    expect(chart.has("Bar: Mix")).toBe(false)
    expect(chart.text("Value: Mix").chars).toBe("+0")
    expect(() => drawn("waterfall", { steps: [["Price", null]] })).toThrow(/waterfall: give every step a number/)
    expect(() => drawn("waterfall", { steps: [["Dec 25", 3]] })).toThrow(
      /waterfall: give the start, every step and the end different names/,
    )
  })

  const definitions = {
    title: "",
    start: ["Satellite accounts", 277],
    steps: [
      ["Retail", -55],
      ["Our method", 222],
      ["Computing", 3],
      ["Footwear", -25],
      ["Neighbour", 200],
      ["Embedded", -54],
    ],
    subtotals: ["Our method", "Neighbour"],
    end: "Earlier study",
  }

  it("stands a subtotal on the zero line at its level, unsigned and bold, and runs the next step from it", () => {
    const chart = drawn("waterfall", definitions)
    const zero = chart.at("Zero line").y
    const scale = chart.at("Bar: Satellite accounts").h / 277
    expect(bottom(chart.at("Bar: Our method"))).toBeCloseTo(zero)
    expect(chart.at("Bar: Our method").h).toBeCloseTo(222 * scale)
    expect(chart.fill("Bar: Our method")).toEqual({ kind: "solid", color: { var: "total" } })
    expect(chart.text("Value: Our method").chars).toBe("222")
    expect(bold(chart.text("Value: Our method"))).toBe(true)
    expect(bottom(chart.at("Bar: Computing"))).toBeCloseTo(zero - 222 * scale)
    expect(chart.text("Value: Earlier study").chars).toBe("146")
    expect(chart.problems()).toEqual([])
  })

  it("refuses a subtotal that is not the running total, naming the running total", () => {
    expect(() =>
      drawn("waterfall", {
        ...definitions,
        steps: [
          ["Retail", -55],
          ["Our method", 230],
        ],
        subtotals: ["Our method"],
      }),
    ).toThrow(/waterfall: the subtotal "Our method" is 230 but the steps before it add up to 222/)
    expect(() => drawn("waterfall", { ...definitions, subtotals: ["Nowhere"] })).toThrow(
      /waterfall: each subtotal must name a step/,
    )
  })

  it("stands twelve subtotals on the zero line", () => {
    const steps = Array.from({ length: 24 }, (_, i) =>
      i % 2 === 0 ? [`Step ${String(i)}`, 1] : [`T${String(i)}`, 10 + (i + 1) / 2],
    )
    const subtotals = steps.filter((_, i) => i % 2 === 1).map(([name]) => name)
    const chart = drawn("waterfall", { title: "", start: ["S", 10], steps, subtotals, end: "E" })
    for (const name of subtotals) expect(bottom(chart.at(`Bar: ${String(name)}`))).toBeCloseTo(chart.at("Zero line").y)
    expect(chart.problems()).toEqual([])
  })

  const margin = {
    title: "",
    start: ["FY25", 14.3],
    steps: [
      ["Price", -0.8],
      ["Mix", -0.6],
      ["Wages", -0.4],
      ["Energy", -0.3],
    ],
    end: "FY26",
  }

  it("breaks the axis when the steps are small next to the totals, so each step reads", () => {
    const chart = drawn("waterfall", margin)
    const plot = chart.plot()
    expect(chart.has("Axis break: FY25")).toBe(true)
    expect(chart.has("Axis break: FY26")).toBe(true)
    const fall = 14.3 - 12.2
    const drop = bottom(chart.at("Bar: Energy")) - chart.at("Bar: Price").y
    expect(drop / plot.h).toBeGreaterThan(0.3)
    const breakMark = chart.at("Axis break: FY25")
    expect(breakMark.y).toBeGreaterThan(chart.at("Bar: FY25").y)
    expect(bottom(breakMark)).toBeLessThan(bottom(chart.at("Bar: FY25")))
    expect(chart.text("Value: FY26").chars).toBe("12.2")
    expect(fall).toBeCloseTo(2.1)
    expect(chart.problems()).toEqual([])
  })

  it("prints the claimed change on a bracket from the first bar to the last, clear of every value", () => {
    const chart = drawn("waterfall", { ...margin, change: "−15%" })
    const bracket = chart.at("Change bracket")
    expect(bracket.x).toBeCloseTo(centre(chart.at("Bar: FY25")))
    expect(right(bracket)).toBeCloseTo(centre(chart.at("Bar: FY26")))
    expect(bottom(bracket)).toBeLessThan(chart.at("Value: FY25").y)
    expect(chart.text("Change").chars).toBe("−15%")
    expect(bottom(chart.at("Change"))).toBeLessThanOrEqual(bracket.y)
    expect(chart.at("Change").y).toBeGreaterThanOrEqual(0)
    expect(centre(chart.at("Change"))).toBeCloseTo(centre(bracket))
    expect(chart.problems()).toEqual([])
    expect(drawn("waterfall", margin).has("Change bracket")).toBe(false)
  })

  it("keeps the zero line and no break when the steps span much of the totals or cross zero", () => {
    expect(drawn("waterfall", {}).has("Axis break: Dec 25")).toBe(false)
    expect(drawn("waterfall", definitions).has("Axis break: Satellite accounts")).toBe(false)
    expect(
      drawn("waterfall", {
        ...margin,
        steps: [
          ["Write-off", -20],
          ["Recovery", 6],
        ],
      }).has("Axis break: FY25"),
    ).toBe(false)
  })

  it("checks a claimed change against the start and end totals", () => {
    expect(drawn("waterfall", { ...margin, change: "Margin" }).text("Change").chars).toBe("Margin −15%")
    expect(() => drawn("waterfall", { ...margin, change: "+15%" })).toThrow(/waterfall: change says "\+15%"/)
    expect(() => drawn("waterfall", { ...margin, change: "CAGR" })).toThrow(/no CAGR on a waterfall/)
  })
})
