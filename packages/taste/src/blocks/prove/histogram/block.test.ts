import { describe, expect, it } from "vitest"

import { accent, bold, bottom, centre, drawn, right } from "../../../testing/drawn-chart.js"

const shares = [9, 24, 21, 14, 10, 8, 6, 4, 4]
const bins = ["0–2", "2–4", "4–6", "6–8", "8–10", "10–12", "12–14", "14–16", "16+"]
const muted = { kind: "solid", color: { var: "text" } }

describe("the histogram block", () => {
  it("stands one column per bin on the zero line, its height in proportion to its count", () => {
    const chart = drawn("histogram", {})
    const zero = chart.at("Zero line").y
    const unit = chart.at("Column: 2–4").h / 24
    bins.forEach((bin, i) => {
      const column = chart.at(`Column: ${bin}`)
      expect(bottom(column)).toBeCloseTo(zero)
      expect(column.h).toBeCloseTo(shares[i]! * unit)
      expect(chart.text(`Value: ${bin}`).chars).toBe(`${String(shares[i])}%`)
      expect(bottom(chart.at(`Value: ${bin}`))).toBeCloseTo(column.y)
    })
    expect(chart.problems()).toEqual([])
  })

  it("leaves a narrow gap between columns, so the bins read as one continuous scale", () => {
    const chart = drawn("histogram", {})
    for (let i = 1; i < bins.length; i += 1) {
      const [before, after] = [chart.at(`Column: ${bins[i - 1]!}`), chart.at(`Column: ${bins[i]!}`)]
      expect(after.w).toBeCloseTo(before.w)
      expect((after.x - right(before)) / before.w).toBeCloseTo((1 - 0.88) / 0.88)
    }
  })

  it("labels every closed edge between bins, the open last bin under its bar, and names the measure once below", () => {
    const chart = drawn("histogram", {})
    const edges = ["0", "2", "4", "6", "8", "10", "12", "14", "16+"]
    const gap = chart.at("Column: 2–4").x - right(chart.at("Column: 0–2"))
    edges.forEach((edge, k) => {
      const tick = chart.at(`Edge: ${edge}`)
      const mark = chart.at(`Edge: ${edge} mark`)
      const label = chart.at(`Edge: ${edge} label`)
      const column = chart.at(`Column: ${bins[k]!}`)
      expect(chart.text(`Edge: ${edge} label`).chars).toBe(edge)
      expect(tick.x + centre(mark)).toBeCloseTo(edge.endsWith("+") ? centre(column) : column.x - gap / 2)
      expect(tick.y + mark.y).toBeCloseTo(chart.at("Zero line").y)
      expect(centre(label)).toBeCloseTo(centre(mark))
      expect(label.y).toBeGreaterThan(bottom(mark))
    })
    expect(chart.has("Edge: 16")).toBe(false)
    expect(chart.text("Measure").chars).toBe("Weeks from first notice to payment")
    expect(chart.at("Measure").y).toBeGreaterThanOrEqual(bottom(chart.at("Edge: 0")))
  })

  it("paints the bins the title is about in the accent with bold counts, and the rest in one muted colour", () => {
    const chart = drawn("histogram", {})
    for (const bin of ["12–14", "14–16", "16+"]) {
      expect(chart.fill(`Column: ${bin}`)).toEqual(accent)
      expect(bold(chart.text(`Value: ${bin}`))).toBe(true)
    }
    for (const bin of ["0–2", "4–6", "10–12"]) {
      expect(chart.fill(`Column: ${bin}`)).toEqual(muted)
      expect(bold(chart.text(`Value: ${bin}`))).toBe(false)
    }
    const none = drawn("histogram", { focus: [] })
    for (const bin of bins) expect(none.fill(`Column: ${bin}`)).toEqual(accent)
  })

  it("names an open first bin at the start of the axis, labels its edge, and lights a run of bins from the first", () => {
    const chart = drawn("histogram", {
      from: 20,
      width: 10,
      counts: [6, 14, 22, 19, 12, 7],
      open: "first",
      focus: [null, 30],
      measure: "Age at first job, years",
    })
    const gap = chart.at("Column: 30–40").x - right(chart.at("Column: 20–30"))
    expect(chart.text("Edge: under 20 label").chars).toBe("under 20")
    expect(centre(chart.at("Edge: under 20"))).toBeCloseTo(centre(chart.at("Column: under 20")))
    expect(centre(chart.at("Edge: 20"))).toBeCloseTo(chart.at("Column: 20–30").x - gap / 2)
    expect(chart.text("Edge: 70 label").chars).toBe("70")
    expect(chart.fill("Column: under 20")).toEqual(accent)
    expect(chart.fill("Column: 20–30")).toEqual(accent)
    expect(chart.fill("Column: 30–40")).toEqual(muted)
    expect(chart.problems()).toEqual([])
  })

  it("keeps an empty bin's slot with a 0 and no column", () => {
    const chart = drawn("histogram", { counts: [9, 24, 21, 0, 10, 8, 6, 4, 4] })
    expect(chart.has("Column: 6–8")).toBe(false)
    expect(chart.text("Value: 6–8").chars).toBe("0%")
    const pitch = chart.at("Column: 4–6").x - chart.at("Column: 2–4").x
    expect(chart.at("Column: 8–10").x - chart.at("Column: 4–6").x).toBeCloseTo(2 * pitch)
  })

  it("labels every second edge once there are more than twelve bins", () => {
    const counts = Array.from({ length: 20 }, (_, i) => 10 + ((i * 7) % 11))
    const chart = drawn("histogram", { from: 0, width: 5, counts, open: "none", focus: [] })
    expect(chart.has("Edge: 0")).toBe(true)
    expect(chart.has("Edge: 5")).toBe(false)
    expect(chart.has("Edge: 10")).toBe(true)
    expect(chart.has("Edge: 100")).toBe(true)
    expect(chart.problems()).toEqual([])
    const open = drawn("histogram", { from: 0, width: 5, counts, open: "last", focus: [] })
    expect(open.has("Edge: 95+")).toBe(true)
    expect(open.has("Edge: 90")).toBe(false)
    expect(open.has("Edge: 85")).toBe(false)
    expect(open.has("Edge: 80")).toBe(true)
  })

  it("refuses too few or too many bins, a negative count and a focus off the bin edges", () => {
    expect(() => drawn("histogram", { counts: [3, 5, 2], open: "none", focus: [] })).toThrow(
      /histogram: you gave 3 bins.*at least 5.*narrower bins.*bar block/,
    )
    expect(() => drawn("histogram", { counts: Array.from({ length: 31 }, () => 4), open: "none", focus: [] })).toThrow(
      /histogram: you gave 31 bins.*at most 30.*wider bins/,
    )
    expect(() => drawn("histogram", { counts: [9, 24, -21, 14, 10, 8, 6, 4, 4] })).toThrow(/histogram: counts must be/)
    expect(() => drawn("histogram", { focus: [13, null] })).toThrow(/histogram: focus.*13.*not a bin edge/)
    expect(() => drawn("histogram", { focus: [12] })).toThrow(/histogram: focus/)
  })
})
