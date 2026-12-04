import { describe, expect, it } from "vitest"

import { centre, drawn, middle } from "./testing/drawn-chart.js"
import { refusal } from "./testing/refusal.js"

describe("candlestick", () => {
  it("discloses missing prices and keeps their trading slots", () => {
    const plot = drawn("candlestick", {
      sessions: [
        ["2025-06-02", [20, 24, 18, 22]],
        ["2025-06-03", null],
        ["2025-06-04", [22, 23, 19, 20]],
      ],
      gapNote: "3 June prices unavailable.",
    })
    expect(centre(plot.at("Session: 2025-06-02"))).toBeCloseTo(centre(plot.at("Candle: 2025-06-02")))
    expect(plot.text("Session: 2025-06-02").chars).toBe("2 Jun")
    expect(plot.has("Candle: 2025-06-03")).toBe(false)
    expect(plot.text("Note").chars).toMatch(/3 June prices\s+unavailable\./u)
    expect(plot.at("Candle: 2025-06-04").x - plot.at("Candle: 2025-06-02").x).toBeGreaterThan(
      plot.at("Candle: 2025-06-02").w * 2,
    )
  })

  it("refuses reversed dates and prices outside their daily range", () => {
    expect(
      refusal("candlestick", {
        sessions: [
          ["2025-06-04", [20, 24, 18, 22]],
          ["2025-06-03", [20, 24, 18, 22]],
        ],
      }).field,
    ).toBe("sessions")
    expect(
      refusal("candlestick", {
        sessions: [
          ["2025-06-03", [20, 21, 18, 22]],
          ["2025-06-04", [20, 24, 18, 22]],
        ],
      }).field,
    ).toBe("sessions")
  })
})

describe("forest plot", () => {
  it("shows the pooled result and inverse variance method for the sample", () => {
    const plot = drawn("forest-plot", {})
    expect(plot.text("Pooled interval").chars).toBe("0.84 (0.74–0.96)")
    const diamond = plot.at("Pooled estimate: All studies")
    expect(plot.at("Effect axis").y - (diamond.y + diamond.h)).toBeGreaterThanOrEqual(8)
    expect(plot.text("Direction: treatment").chars).toBe("Favours treatment")
    expect(plot.text("Note").chars).toMatch(/random-effects,\s+inverse-variance/u)
  })

  it("shares a row between the study, estimate and printed interval", () => {
    const plot = drawn("forest-plot", {
      studies: [
        ["Pilot", [0.8, 0.6, 1, 3]],
        ["Follow-up", null],
      ],
    })
    expect(middle(plot.at("Study: Pilot"))).toBeCloseTo(middle(plot.at("Estimate: Pilot")))
    expect(middle(plot.at("Interval text: Pilot"))).toBeCloseTo(middle(plot.at("Estimate: Pilot")))
    expect(plot.text("Interval text: Follow-up").chars).toBe("Not estimable")
    expect(plot.has("Estimate: Follow-up")).toBe(false)
    expect(plot.has("Pooled heading")).toBe(false)
  })

  it("refuses a nonpositive ratio", () => {
    expect(
      refusal("forest-plot", {
        studies: [
          ["Pilot", [0, 0, 1, 1]],
          ["Follow-up", null],
        ],
      }).field,
    ).toBe("studies")
  })
})
