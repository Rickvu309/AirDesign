import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, right } from "../../../testing/drawn-chart.js"
import { sampleOf } from "../../../testing/samples.js"
import { notesOf } from "../../../tree/index.js"

const numbersIn = (d: string) => [...d.matchAll(/-?[0-9.]+/g)].map(([each]) => Number(each))
const arcRadii = (d: string) => [...d.matchAll(/A([0-9.]+) ([0-9.]+) /g)].map(([, rx, ry]) => [Number(rx), Number(ry)])

const shareAt = (x: number, y: number) => Math.atan2((x - 0.5) * 2, 1 - y) / Math.PI + 0.5

const fillEnd = (chart: ReturnType<typeof drawn>) => {
  const numbers = numbersIn(chart.path("Fill"))
  return shareAt(numbers[7]!, numbers[8]!)
}

describe("the gauge block", () => {
  it("names the county and period for the reported reading and target", () => {
    const chart = drawn("gauge", sampleOf("gauge"))
    expect(chart.text("Subtitle").chars).toContain("Buckinghamshire")
    expect(chart.text("Subtitle").chars).toContain("year to June 2025")
    expect(chart.text("Value").chars).toBe("48.2%")
    expect(chart.text("Comparison").chars).toBe("Target 50.9%")
  })

  it("fills a round half arc from the minimum on a light track and prints the value large inside it", () => {
    const chart = drawn("gauge", {})
    const dial = chart.at("Dial")
    expect(dial.w).toBe(dial.h * 2)
    expect(chart.at("Track")).toMatchObject({ x: 0, y: 0, w: dial.w, h: dial.h })
    expect(fillEnd(chart)).toBeCloseTo(0.48)
    expect(chart.fill("Fill")).toEqual(accent)
    expect(chart.fill("Track")).toMatchObject({ color: { var: "text" }, opacity: expect.any(Number) })
    for (const [rx, ry] of arcRadii(chart.path("Track"))) expect(rx! * 2).toBeCloseTo(ry!)
    expect(chart.text("Value").chars).toBe("48%")
    const reading = chart.at("Reading")
    expect(centre(reading)).toBeCloseTo(dial.w / 2)
    expect(bottom(reading)).toBeLessThanOrEqual(dial.h)
    expect(centre(chart.at("Value"))).toBeCloseTo(reading.w / 2)
    expect(chart.problems()).toEqual([])
  })

  it("labels the minimum and the maximum with numbers under the two ends of the arc", () => {
    const chart = drawn("gauge", {})
    const dial = chart.at("Dial")
    const scale = chart.at("Scale")
    expect(chart.text("Minimum").chars).toBe("0%")
    expect(chart.text("Maximum").chars).toBe("100%")
    expect([scale.x, scale.w]).toEqual([dial.x, dial.w])
    expect(scale.y).toBeGreaterThanOrEqual(bottom(dial))
    expect(chart.at("Minimum").x).toBe(0)
    expect(right(chart.at("Maximum"))).toBeCloseTo(scale.w)
  })

  it("marks the target across the arc and names it under the value", () => {
    const chart = drawn("gauge", {})
    const [fromX, fromY, toX, toY] = numbersIn(chart.path("Target"))
    expect(shareAt(fromX!, fromY!)).toBeCloseTo(0.55)
    expect(shareAt(toX!, toY!)).toBeCloseTo(0.55)
    expect(chart.text("Comparison").chars).toBe("Target 55%")
    expect(chart.at("Comparison").y).toBeGreaterThanOrEqual(bottom(chart.at("Value")) - 0.01)
    expect(bottom(chart.at("Comparison"))).toBeLessThanOrEqual(bottom(chart.at("Dial")) + 0.01)
    expect(drawn("gauge", { targetName: "Safe level" }).text("Comparison").chars).toBe("Safe level 55%")
  })

  it("fills a value past the maximum to the end and says above range with the true value", () => {
    const chart = drawn("gauge", { value: 112 })
    expect(fillEnd(chart)).toBeCloseTo(1)
    expect(centre(chart.at("Range"))).toBeCloseTo(chart.at("Scale").w / 2)
    expect(chart.text("Value").chars).toBe("112%")
    expect(chart.text("Range").chars).toBe("Above range")
    expect(chart.problems()).toEqual([])
  })

  it("leaves the arc empty and says below range for a value under the minimum", () => {
    const chart = drawn("gauge", { value: -4 })
    expect(chart.has("Fill")).toBe(false)
    expect(chart.text("Value").chars).toBe("−4%")
    expect(chart.text("Range").chars).toBe("Below range")
    expect(chart.problems()).toEqual([])
  })

  it("draws the empty track and prints n/a for a missing value", () => {
    const chart = drawn("gauge", { value: null })
    expect(chart.has("Fill")).toBe(false)
    expect(chart.has("Track")).toBe(true)
    expect(chart.text("Value").chars).toBe("n/a")
    expect(chart.has("Range")).toBe(false)
    expect(chart.problems()).toEqual([])
  })

  it("keeps a value inside the scale free of any range note and prints decimals as given", () => {
    const chart = drawn("gauge", { value: 7.4, minimum: 0, maximum: 10, target: 8, suffix: "" })
    expect(chart.has("Range")).toBe(false)
    expect(chart.text("Value").chars).toBe("7.4")
    expect(chart.text("Minimum").chars).toBe("0.0")
    expect(chart.text("Maximum").chars).toBe("10.0")
    expect(fillEnd(chart)).toBeCloseTo(0.74)
  })

  it("refuses several measures, a scale with no room and a target off the scale", () => {
    expect(() => drawn("gauge", { value: [48, 52] })).toThrow(/gauge: value must be .*bar.*target against actual/)
    expect(() => drawn("gauge", { maximum: null })).toThrow(/gauge: maximum must be .*KPI block/)
    expect(() => drawn("gauge", { minimum: 100, maximum: 100 })).toThrow(
      /gauge: the maximum, 100, must be above the minimum, 100/,
    )
    expect(() => drawn("gauge", { target: 120 })).toThrow(/gauge: the target, 120, is outside the scale from 0 to 100/)
  })

  it("notes a missing target and draws the dial without one", () => {
    expect(notesOf(() => drawn("gauge", {}))).toEqual([])
    let chart: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (chart = drawn("gauge", { target: null })))).toEqual([
      { field: "target", code: "block-form", note: expect.stringContaining("KPI block") },
    ])
    expect(chart!.has("Target")).toBe(false)
    expect(chart!.has("Comparison")).toBe(false)
    expect(chart!.text("Value").chars).toBe("48%")
    expect(chart!.problems()).toEqual([])
  })
})
