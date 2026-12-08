import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"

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

  it("refuses a focus that names no position and too few positions", () => {
    expect(refusal("spectrum", { focus: "Robots" }).field).toBe("focus")
    expect(
      refusal("spectrum", {
        items: [
          { name: "A", caption: "" },
          { name: "B", caption: "" },
        ],
      }).field,
    ).toBe("items")
  })
})
