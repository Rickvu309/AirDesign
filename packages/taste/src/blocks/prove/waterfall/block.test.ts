import { describe, expect, it } from "vitest"

import { bold, bottom, drawn, middle, right } from "../../../testing/drawn-chart.js"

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
})
