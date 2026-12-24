import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { accent, bottom, centre, drawn, middle, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

const pointsOf = (d: string) =>
  [...d.matchAll(/([ML])(-?[\d.e-]+) (-?[\d.e-]+)/g)].map(([, move, x, y]) => ({ move, x: Number(x), y: Number(y) }))

const pilotSample = { marker: "W4", markerLabel: "Pilot starts" }
const low = 2.5
const span = 2
const level = (value: number) => 1 - (value - low) / span

describe("the line block", () => {
  it("zooms to round ticks around values far from zero, the focus in the accent and drawn last", () => {
    const chart = drawn("line", pilotSample)
    expect([1, 2, 3, 4, 5].map((at) => chart.text(`Zoomed tick ${String(at)}`).chars)).toEqual([
      "2.5",
      "3.0",
      "3.5",
      "4.0",
      "4.5",
    ])
    expect(chart.has("Zoomed gridline 1")).toBe(false)
    expect(chart.has("Zero line")).toBe(false)
    const area = chart.at("Series: Pilot stores")
    expect(chart.at("Series: Control stores")).toEqual(area)
    for (const at of [2, 3, 4, 5]) {
      const tick = (at - 1) / 4
      expect(middle(chart.at(`Zoomed gridline ${String(at)}`))).toBeCloseTo(area.y + area.h * (1 - tick))
      expect(middle(chart.at(`Zoomed tick ${String(at)}`))).toBeCloseTo(area.y + area.h * (1 - tick))
      expect(right(chart.at(`Zoomed tick ${String(at)}`))).toBeCloseTo(area.x)
    }
    expect(chart.at("Axis line").y).toBeCloseTo(bottom(area) - chart.at("Axis line").h / 2)
    const pilot = [3.1, 3.0, 3.2, 3.9, 4.2, 4.3, 4.4, 4.5]
    const points = pointsOf((doom.propOf(chart.node("Series: Pilot stores")!, "geometry") as { d: string }).d)
    expect(points.map(({ x }) => x)).toEqual(pilot.map((_, i) => i / 7))
    points.forEach(({ y }, i) => expect(y).toBeCloseTo(level(pilot[i]!)))
    expect(doom.propOf(chart.node("Series: Pilot stores")!, "strokes")).toEqual([accent])
    expect(chart.opacity("Series: Pilot stores")).toBeUndefined()
    expect(chart.opacity("Series: Control stores")).toBe(0.4)
    expect(chart.order("Series: Pilot stores")).toBeGreaterThan(chart.order("Series: Control stores"))
    expect(chart.problems()).toEqual([])
  })

  it("keeps the zero line and ticks from zero when the values span much of their height", () => {
    const chart = drawn("line", { series: [["Orders", [1, 2, 3, 4, 5, 6, 7, 8]]] })
    expect(chart.text("Tick 1").chars).toBe("0")
    expect(chart.has("Zero line")).toBe(true)
    const flat = drawn("line", { series: [["Orders", [7, 7, 7, 7, 7, 7, 7, 7]]] })
    expect(flat.text("Tick 1").chars).toBe("0")
    expect(flat.has("Zero line")).toBe(true)
  })

  it("lights the first series when the agent names no focus", () => {
    const chart = drawn("line", {
      series: [
        ["Control stores", [3.0, 3.1, 3.1, 3.2, 3.3, 3.2, 3.3, 3.3]],
        ["Pilot stores", [3.1, 3.0, 3.2, 3.9, 4.2, 4.3, 4.4, 4.5]],
      ],
    })
    expect(doom.propOf(chart.node("Series: Control stores")!, "strokes")).toEqual([accent])
    expect(chart.text("Gap label").chars).toBe("−1.2\u00a0pts")
  })

  it("names each line at its end with its last value in bold, and labels the gap between two lines", () => {
    const chart = drawn("line", pilotSample)
    const area = chart.at("Series: Pilot stores")
    expect(chart.text("Label: Pilot stores")).toMatchObject({
      chars: "4.5 Pilot stores",
      spans: [{ end: 3, bold: true }, { end: 16 }],
    })
    expect(chart.text("Label: Control stores").chars).toBe("3.3 Control stores")
    for (const [label, value] of [
      ["Label: Pilot stores", 4.5],
      ["Label: Control stores", 3.3],
    ] as const) {
      expect(chart.at(label).x).toBeCloseTo(right(area))
      expect(middle(chart.at(label))).toBeCloseTo(area.y + area.h * level(value))
    }
    expect(chart.text("Gap label")).toMatchObject({
      chars: "+1.2\u00a0pts",
      spans: [{ bold: true, color: { var: "accent1" } }],
    })
    const gap = chart.at("Gap")
    expect(centre(gap)).toBeCloseTo(right(area))
    expect(gap.y).toBeCloseTo(area.y + area.h * level(4.5))
    expect(bottom(gap)).toBeCloseTo(area.y + area.h * level(3.3))
    expect(chart.has("End 1")).toBe(false)
  })

  it("marks the period a change began with a solid line over the plot and its name above", () => {
    const chart = drawn("line", pilotSample)
    const area = chart.at("Series: Pilot stores")
    const at = area.x + (area.w * 3) / 7
    expect(centre(chart.at("Marker"))).toBeCloseTo(at)
    expect(chart.at("Marker")).toMatchObject({ y: area.y, h: area.h })
    expect(doom.propOf(chart.node("Marker")!, "geometry")).toEqual({ kind: "rect" })
    expect(chart.text("Marker label")).toMatchObject({ chars: "Pilot starts", spans: [{ color: { var: "text2" } }] })
    expect(centre(chart.at("Marker label"))).toBeCloseTo(at)
    expect(bottom(chart.at("Marker label"))).toBeLessThanOrEqual(area.y)
    expect(drawn("line", {}).has("Marker")).toBe(false)
  })

  it("breaks a line at a missing value and ends it at the last value it has", () => {
    const chart = drawn("line", {
      periods: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
      series: [["Orders", [12, 14, null, 15, 18, null]]],
      focus: "",
      marker: "",
    })
    const points = pointsOf((doom.propOf(chart.node("Series: Orders")!, "geometry") as { d: string }).d)
    expect(points.map(({ move, x }) => `${move}${String(x * 5)}`)).toEqual(["M0", "L1", "M3", "L4"])
    expect(chart.text("Label: Orders").chars).toBe("18 Orders")
    expect(chart.has("Gap")).toBe(false)
    expect(chart.problems()).toEqual([])
  })

  it("names at most a dozen periods, always the first and the last", () => {
    const periods = Array.from({ length: 36 }, (_, i) => `M${String(i + 1)}`)
    const chart = drawn("line", {
      periods,
      series: [["Orders", periods.map((_, i) => 10 + (i % 5))]],
      focus: "",
      marker: "",
    })
    const named = periods.flatMap((period, i) => (chart.has(`Period: ${period}`) ? [i + 1] : []))
    expect(named).toEqual([1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 36])
    expect(chart.problems()).toEqual([])
  })

  it("refuses one period, a series of another length and a marker that is not a period", () => {
    expect(() => drawn("line", { periods: ["A"] })).toThrow(/line: periods must be a list of 2 to 120/)
    expect(() => drawn("line", { series: [["Pilot stores", [1, 2, 3]]] })).toThrow(
      /line: give each series one value per period, 8 values/,
    )
    expect(() => drawn("line", { marker: "W9" })).toThrow(/line: marker must be "" or one of "W1"/)
    expect(() => drawn("line", { markerLabel: "Pilot starts" })).toThrow(
      /line: markerLabel names what began at the marker/,
    )
    expect(() => drawn("line", { focus: "Test" })).toThrow(/line: focus must be "" or one of "Pilot stores"/)
  })

  it("notes fewer than six periods or more than four series, draws them, and refuses end labels that collide", () => {
    expect(notesOf(() => drawn("line", {}))).toEqual([])
    const apart = (periods: number, series: number, step: number) => ({
      periods: Array.from({ length: periods }, (_, at) => `W${String(at + 1)}`),
      series: Array.from({ length: series }, (_, at) => [
        `Store ${String(at + 1)}`,
        Array.from({ length: periods }, (_, week) => at * step + (week % 3)),
      ]),
    })
    for (const [props, field, said] of [
      [apart(2, 2, 10), "periods", "2 periods are fewer than the 6"],
      [apart(4, 2, 10), "periods", "4 periods are fewer than the 6"],
      [apart(5, 2, 10), "periods", "5 periods are fewer than the 6"],
      [apart(6, 5, 10), "series", "5 series are more than the 4"],
      [apart(6, 8, 10), "series", "8 series are more than the 4"],
    ] as const) {
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("line", props)))).toEqual([
        { field, code: "block-count", note: expect.stringContaining(said) },
      ])
      expect(chart!.problems(), said).toEqual([])
    }
    expect(() => drawn("line", apart(6, 8, 0))).toThrow(expect.objectContaining({ field: "box" }))
  })

  it("marks a zoomed axis with a break at its floor, and keeps zero when the agent asks", () => {
    const zoomed = drawn("line", pilotSample)
    expect(zoomed.has("Axis break")).toBe(true)
    const floor = zoomed.at("Axis line")
    const mark = zoomed.at("Axis break")
    expect(middle(mark)).toBeCloseTo(middle(floor))
    expect(mark.x).toBeLessThan(zoomed.at("Series: Pilot stores").x + zoomed.at("Series: Pilot stores").w / 7)
    const level = drawn("line", { ...pilotSample, axis: "zero" })
    expect(level.text("Tick 1").chars).toBe("0")
    expect(level.has("Zero line")).toBe(true)
    expect(level.has("Axis break")).toBe(false)
    expect(drawn("line", { series: [["Orders", [1, 2, 3, 4, 5, 6, 7, 8]]] }).has("Axis break")).toBe(false)
  })

  const wavy = (count: number) => ({
    periods: Array.from({ length: count }, (_, i) => `W${String(i + 1)}`),
    series: [["Orders", Array.from({ length: count }, (_, i) => 50 + (40 * Math.sin(i)) / 3)]] as const,
  })
  const drawnPoints = (count: number) => pointsOf(drawn("line", wavy(count)).path("Series: Orders"))

  it("draws 120 periods of long decimals through the same points to within a tenth of a pixel", () => {
    const { series } = wavy(120)
    const chart = drawn("line", wavy(120))
    const points = pointsOf(chart.path("Series: Orders"))
    expect(points).toHaveLength(120)
    points.forEach(({ x }, i) => expect(Math.abs(x - i / 119) * 1680).toBeLessThan(0.1))
    const values = series[0][1]
    const [top, bottomAt] = [points[0]!, points[11]!]
    const perUnit = (bottomAt.y - top.y) / (values[11]! - values[0]!)
    points.forEach(({ y }, i) => expect(y).toBeCloseTo(top.y + (values[i]! - values[0]!) * perUnit, 3))
  })

  it("keeps every digit of a line that already fits", () => {
    expect(drawnPoints(100).map(({ x }) => x)).toEqual(Array.from({ length: 100 }, (_, i) => i / 99))
  })
})
