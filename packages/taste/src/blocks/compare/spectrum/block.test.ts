import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const positions = (count: number) => ({
  items: Array.from({ length: count }, (_, at) => ({ name: `Step ${String(at + 1)}`, caption: "Short note" })),
  focus: "",
})

describe("the spectrum", () => {
  it("names both ends and pins the positions evenly along one thick band", () => {
    const sample = drawn("spectrum", {})
    expect(sample.text("Words").chars).toBe("Automated")
    const pins = ["Manual handling", "Digital forms", "Rule-based triage"].map((key) => sample.at(`Pin: ${key}`))
    expect(pins[1]!.x - pins[0]!.x).toBeCloseTo(pins[2]!.x - pins[1]!.x)
    expect(sample.at("Band").w).toBeGreaterThan(pins[2]!.x)
    expect(sample.at("Band").h).toBeGreaterThan(sample.at("Point").h)
  })

  it("marks only the focus position as Current", () => {
    expect(drawn("spectrum", {}).text("Current").chars).toBe("Current")
    expect(drawn("spectrum", { focus: "" }).has("Current")).toBe(false)
  })

  it("refuses a focus that names no position and a line with one position", () => {
    expect(refusal("spectrum", { focus: "Robots" }).field).toBe("focus")
    expect(refusal("spectrum", positions(1)).field).toBe("items")
  })

  it("notes two positions and an eighth, and draws them", () => {
    expect(pastLimit("spectrum", positions(7))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("spectrum", positions(2))).toEqual({
      notes: [expect.stringMatching(/^items block-count: 2 positions make a thin/)],
      problems: [],
    })
    expect(pastLimit("spectrum", positions(8))).toEqual({
      notes: [expect.stringMatching(/^items block-count: 8 positions are more than the 7/)],
      problems: [],
    })
    expect(pastLimit("spectrum", positions(12))).toEqual({
      notes: [expect.stringMatching(/^items block-count: 12 positions/)],
      problems: [],
    })
  })
})
