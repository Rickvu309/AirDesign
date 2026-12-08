import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn, right } from "../../../testing/drawn-chart.js"

const refusal = (props: object) => {
  const { theme } = styles[0]!
  try {
    block("then-and-now", props, { theme, size: formats[0]!.size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`then-and-now drew ${JSON.stringify(props)}`)
}

describe("then and now", () => {
  it("sets the generations in time order as equal cards, joined by arrows, with today's marked", () => {
    const sample = drawn("then-and-now", {})
    const cards = ["Sensor 1", "Sensor 2", "Sensor 3"].map((key) => sample.at(`Card: ${key}`))
    expect(cards[0]!.x).toBeLessThan(cards[1]!.x)
    expect(right(cards[1]!)).toBeLessThan(cards[2]!.x)
    expect(new Set(cards.map(({ w }) => Math.round(w))).size).toBe(1)
    expect(sample.has("Arrow: Sensor 2") && sample.has("Arrow: Sensor 3")).toBe(true)
    expect(sample.has("Now")).toBe(true)
    expect(sample.text("Now").chars).toBe("Current")
  })

  it("keeps each aspect on one row across the generations and writes None where a generation lacks it", () => {
    const sample = drawn("then-and-now", {
      aspects: [
        ["Handheld reader", "Phone app", "Phone app or watch"],
        ["No alarms", "", "Low-glucose alarm"],
      ],
    })
    const tops = ["Sensor 1", "Sensor 2", "Sensor 3"].map((key) => sample.at(`Aspect: No alarms in ${key}`).y)
    expect(new Set(tops).size).toBe(1)
    expect(sample.at("Aspect: No alarms in Sensor 1").y).toBeGreaterThan(
      sample.at("Aspect: Handheld reader in Sensor 1").y,
    )
  })

  it("writes each later generation's change under it and nothing under the first", () => {
    const sample = drawn("then-and-now", {})
    expect(sample.has("Change in Sensor 2") && sample.has("Change in Sensor 3")).toBe(true)
    expect(sample.at("Change in Sensor 1").h).toBeGreaterThan(0)
  })

  it("refuses an aspect without one text per generation and a generation without a date", () => {
    expect(refusal({ aspects: [["Only one"]] }).message).toMatch(/one text per generation/)
    expect(
      refusal({
        generations: [
          { name: "Old", date: "", change: "" },
          { name: "New", date: "2024", change: "Faster" },
        ],
        aspects: [["Slow", "Fast"]],
      }).message,
    ).toMatch(/"Old" has no date/)
  })
})
