import { describe, expect, it } from "vitest"

import { drawn } from "./testing/drawn-chart.js"
import { refusal } from "./testing/refusal.js"

describe("the iceberg", () => {
  it("keeps the symptoms above the waterline and the causes below it, deepest last", () => {
    const sample = drawn("iceberg", {})
    const line = sample.at("Waterline")
    expect(sample.at("Symptom: Churn up to 4.1% a month").y).toBeLessThan(line.y)
    const depths = ["Patterns", "Structures", "Mindsets"].map((key) => sample.at(`Level: ${key}`))
    expect(depths[0]!.y).toBeGreaterThanOrEqual(line.y + line.h)
    expect(depths[1]!.y).toBeGreaterThan(depths[0]!.y)
    expect(depths[2]!.y).toBeGreaterThan(depths[1]!.y)
    expect(sample.text("Level: Mindsets cause").chars).toContain("Leaders treat customers")
  })

  it("refuses a level without a cause and too few levels", () => {
    expect(
      refusal("iceberg", {
        levels: [
          { name: "Patterns", cause: "" },
          { name: "Structures", cause: "x" },
        ],
      }).field,
    ).toBe("levels")
    expect(refusal("iceberg", { levels: [{ name: "Patterns", cause: "Spikes" }] }).field).toBe("levels")
    expect(refusal("iceberg", { surface: " " }).field).toBe("surface")
  })
})
