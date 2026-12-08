import { propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { centre, drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"

describe("survival curve", () => {
  it("draws event steps and places each number at risk under its time tick", () => {
    const curve = drawn("survival-curve", {})
    const time = curve.at("Risk time: 12")
    expect(centre(curve.at("Risk count: Treatment · 12"))).toBeCloseTo(centre(time))
    expect(centre(curve.at("Risk count: Control · 12"))).toBeCloseTo(centre(time))
    expect(curve.has("Survival step: Treatment · 1.4")).toBe(true)
    expect(curve.has("Event change: Treatment · 1.4")).toBe(true)
    expect(curve.has("Censor: Treatment · 5")).toBe(true)
    expect(curve.text("Risk time: 30").chars).toBe("30")
    expect(curve.text("Risk count: Treatment · 30").chars).toBe("52")
    expect(curve.text("Risk count: Control · 30").chars).toBe("41")
    expect(curve.text("Note").chars.replace(/\s/gu, " ")).toContain("Vertical ticks mark censoring.")
    expect(curve.at("Survival step: Treatment · 1.4").h).toBeCloseTo(
      propOf(curve.node("Survival track: Control"), "stroke")?.weight ?? 0,
    )
  })

  it("keeps unavailable risk counts and breaks a cumulative incidence curve across missing estimates", () => {
    const curve = drawn("survival-curve", {
      estimateKind: "cumulative incidence",
      riskTimes: [0, 4, 8],
      arms: [
        [
          "Pilot",
          "solid",
          [
            [0, 0],
            [2, 12],
            [4, null],
            [6, 25],
            [8, 32],
          ],
          [null, 60, 45],
          [],
        ],
      ],
    })
    expect(curve.text("Risk count: Pilot · 0").chars).toBe("NA")
    expect(curve.text("Note").chars.replace(/\s/gu, " ")).toContain("NA means unavailable.")
    expect(curve.has("Survival step: Pilot · 6")).toBe(false)
    expect(curve.has("Event change: Pilot · 8")).toBe(true)
  })

  it("keeps the source when a saved curve uses the previous source property", () => {
    const curve = drawn("survival-curve", { sourceLine: "Trial register, 2025" })
    expect(curve.text("Source").chars).toBe("Source: Trial register, 2025")
  })

  it("refuses an increasing survival estimate and an unsupported tail", () => {
    const track = [
      [0, 100],
      [6, 80],
      [12, 90],
    ]
    const arms = [["Treatment", "solid", track, [100, 80, 60], []]]
    expect(refusal("survival-curve", { riskTimes: [0, 6, 12], arms }).message).toMatch(/cannot rise/i)
    expect(
      refusal("survival-curve", {
        riskTimes: [0, 6, 12],
        arms: [
          [
            "Treatment",
            "solid",
            [
              [0, 100],
              [6, 80],
              [12, 55],
            ],
            [100, 30, 2],
            [],
          ],
        ],
      }).message,
    ).toMatch(/end follow-up earlier/i)
    expect(
      refusal("survival-curve", {
        riskTimes: [0, 6, 12],
        arms: [
          [
            "Treatment",
            "solid",
            [
              [0, 100],
              [6, 80],
              [12, 55],
            ],
            [100, 3, null],
            [],
          ],
        ],
      }).message,
    ).toMatch(/end follow-up earlier/i)
  })
})
