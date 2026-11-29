import { describe, expect, it } from "vitest"

import { bold, bottom, drawn, middle, right } from "./testing/drawn-chart.js"

describe("the waterfall block", () => {
  const steps = [-12, 8, 15, -6, -18, 4, -22, -9, 6]

  it("floats each step from the running total before it, and stands both totals on the zero line", () => {
    const chart = drawn("waterfall", {})
    const zero = chart.at("Zero line").y
    const scale = chart.at("Bar 1").h / 86
    expect(bottom(chart.at("Bar 1"))).toBeCloseTo(zero)
    expect(bottom(chart.at("Bar 11"))).toBeCloseTo(zero)
    expect(chart.at("Bar 11").h).toBeCloseTo(52 * scale)
    let level = 86
    steps.forEach((value, i) => {
      const bar = chart.at(`Bar ${String(i + 2)}`)
      expect(bar.h).toBeCloseTo(Math.abs(value) * scale)
      expect(value < 0 ? bar.y : bottom(bar)).toBeCloseTo(zero - level * scale)
      level += value
    })
    expect(chart.text("Value 11").chars).toBe("52")
    expect(chart.problems()).toEqual([])
  })

  it("colours rises, falls and totals by meaning, signs the steps, bolds the totals and hangs a fall's value below it", () => {
    const chart = drawn("waterfall", {})
    expect(chart.fill("Bar 1")).toEqual({ kind: "solid", color: { var: "total" } })
    expect(chart.fill("Bar 2")).toEqual({ kind: "solid", color: { var: "negative" } })
    expect(chart.fill("Bar 3")).toEqual({ kind: "solid", color: { var: "positive" } })
    expect([1, 2, 3].map((at) => chart.text(`Value ${String(at)}`).chars)).toEqual(["86", "−12", "+8"])
    expect(bold(chart.text("Value 1"))).toBe(true)
    expect(bold(chart.text("Value 2"))).toBe(false)
    expect(chart.at("Value 2").y).toBeCloseTo(bottom(chart.at("Bar 2")))
    expect(bottom(chart.at("Value 3"))).toBeCloseTo(chart.at("Bar 3").y)
  })

  it("joins each bar to the next with a step line at the running total, from edge to edge", () => {
    const chart = drawn("waterfall", {})
    for (let i = 1; i <= 10; i += 1) {
      const step = chart.at(`Step line ${String(i)}`)
      const [before, after] = [chart.at(`Bar ${String(i)}`), chart.at(`Bar ${String(i + 1)}`)]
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
    expect(chart.has("Bar 3")).toBe(false)
    expect(chart.text("Value 3").chars).toBe("+0")
    expect(() => drawn("waterfall", { steps: [["Price", null]] })).toThrow(/waterfall: give every step a number/)
    expect(() => drawn("waterfall", { steps: [["Dec 25", 3]] })).toThrow(
      /waterfall: give the start, every step and the end different names/,
    )
  })
})
