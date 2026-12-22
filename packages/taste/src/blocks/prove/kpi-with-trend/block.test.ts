import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { formats, styles } from "../../../index.js"
import { drawn, right } from "../../../testing/drawn-chart.js"
import { isText, type Layer, layersOf } from "../../../testing/layers.js"
import { notesOf } from "../../../tree/index.js"

const delivered = {
  north: [88.4, 89.1, 90.2, 91.0, 92.3, 93.1, 94.0, 94.6, 95.2, 96.1],
  europe: [90.2, 90.0, 90.6, 90.1, 90.4, 89.8, 90.3, 90.1, 90.5, 90.2],
  pacific: [84.1, 85.0, 86.3, 85.8, 87.2, 88.0, 88.9, 89.4, 90.2, 91.0],
}
const quarters = ["Q1 2023", "Q2 2023", "Q3 2023", "Q4 2023", "Q1 2024", "Q2 2024", "Q3 2024", "Q4 2024", "Q1 2025"]
const one = { series: [["Europe", delivered.europe]], periods: [...quarters, "Q2 2025"], focus: "" }

const pointsOf = (chart: ReturnType<typeof drawn>, layer: string) =>
  [...(doom.propOf(chart.node(layer)!, "geometry") as { d: string }).d.matchAll(/([\d.]+) ([\d.]+)/g)].map(
    ([, x, y]) => ({ x: Number(x), y: Number(y) }),
  )

const runsOf = (chart: ReturnType<typeof drawn>, layer: string) =>
  (doom.propOf(chart.node(layer)!, "geometry") as { d: string }).d.split("M").filter((run) => run.trim() !== "")

const wide = formats[0]!
const consulting = styles.find(({ id }) => id === "consulting")!
const panel = () => layersOf("kpi-with-trend", consulting.theme, wide)
const named = (layers: readonly Layer[], start: string) => layers.filter(({ name }) => name.startsWith(start))
const charsOf = (layers: readonly Layer[], start: string) => named(layers, start).map(({ chars }) => chars)
const middle = ({ box }: Layer) => box.y + box.h / 2

describe("the KPI with trend block", () => {
  it("prints each figure's latest value as its big number and marks that point on the trend", () => {
    const chart = drawn("kpi-with-trend", one)
    expect(chart.text("Number: Europe").chars).toBe("90.2%")
    const trend = chart.at("Trend: Europe")
    const dot = chart.at("Latest")
    const track = chart.at("Track")
    const lastPoint = pointsOf(chart, "Track").at(-1)!
    expect(dot.x + dot.w / 2).toBeCloseTo(track.x + lastPoint.x * track.w, 0)
    expect(dot.y + dot.h / 2).toBeCloseTo(track.y + lastPoint.y * track.h, 0)
    expect(right(dot)).toBeLessThanOrEqual(right(trend) + 1)
    expect(chart.problems()).toEqual([])
  })

  it("scales every figure from one range, so one target line sits at the same height in each", () => {
    const layers = panel()
    expect(charsOf(layers, "Number")).toEqual(["96.1%", "90.2%", "91.0%"])
    const targets = named(layers, "Reference")
    expect(targets).toHaveLength(3)
    for (const target of targets) expect(middle(target)).toBeCloseTo(middle(targets[0]!), 0)
    const dots = named(layers, "Latest")
    expect(dots).toHaveLength(3)
    expect(middle(dots[0]!)).toBeLessThan(middle(dots[2]!))
    expect(middle(dots[2]!)).toBeLessThan(middle(dots[1]!))
  })

  it("states the comparison against the target with its sign, and the run of each series", () => {
    const layers = panel()
    expect(charsOf(layers, "Delta")).toEqual(["+1.1\u00a0pts", "\u22124.8\u00a0pts", "\u22124.0\u00a0pts"])
    expect(charsOf(layers, "Against")).toEqual(["vs 95% target", "vs 95% target", "vs 95% target"])
    expect(charsOf(layers, "Run")).toEqual([
      "Steady rise since Q1 2023",
      "No significant change since Q1 2023",
      "Steady rise since Q4 2023",
    ])
    const chart = drawn("kpi-with-trend", {})
    expect(chart.text("Delta: North America").chars.startsWith("+")).toBe(true)
    expect(chart.text("Delta: Europe").chars.startsWith("−")).toBe(true)
  })

  it("compares with the first period and draws no target line when no target is given", () => {
    const chart = drawn("kpi-with-trend", { ...one, target: null })
    expect(chart.text("Delta: Europe").chars).toBe("▶\u00a00.0\u00a0pts")
    expect(chart.text("Against: Europe").chars).toBe("vs Q1 2023")
    expect(chart.has("Reference")).toBe(false)
    const rising = drawn("kpi-with-trend", { ...one, series: [["North America", delivered.north]], target: null })
    expect(rising.text("Delta: North America").chars).toBe("▲\u00a07.7\u00a0pts")
    expect(rising.problems()).toEqual([])
  })

  it("labels the trend's first and last period under it", () => {
    const layers = panel()
    expect(charsOf(layers, "First")).toEqual(["Q1 2023", "Q1 2023", "Q1 2023"])
    expect(charsOf(layers, "Last")).toEqual(["Q2 2025", "Q2 2025", "Q2 2025"])
    const span = named(layers, "First")[0]!
    const track = named(layers, "Track")[0]!
    expect(span.box.y).toBeGreaterThanOrEqual(track.box.y + track.box.h)
    expect(span.box.x).toBeCloseTo(named(layers, "Number")[0]!.box.x, 0)
  })

  it("breaks the trend at a gap and shows the last known value with its date when the latest is missing", () => {
    const gap = delivered.north.map((value, at) => (at === 4 ? null : value))
    const chart = drawn("kpi-with-trend", { ...one, series: [["North America", gap]] })
    expect(runsOf(chart, "Track")).toHaveLength(2)
    expect(chart.problems()).toEqual([])
    const late = delivered.north.map((value, at) => (at === 9 ? null : value))
    const waiting = drawn("kpi-with-trend", { ...one, series: [["North America", late]] })
    expect(waiting.text("Number: North America").chars).toBe("95.2%")
    expect(waiting.text("Against: North America").chars).toBe("vs 95% target")
    expect(waiting.text("Run: North America").chars).toContain("Q2 2025 not yet available, shown as at Q1 2025")
    expect(waiting.text("Last: North America").chars).toBe("Q2 2025")
    expect(waiting.problems()).toEqual([])
  })

  it("keeps every trend at one height when one of four figures still waits for its latest period", () => {
    const plants = drawn("kpi-with-trend", {
      periods: ["Q1 2024", "Q2 2024", "Q3 2024", "Q4 2024", "Q1 2025", "Q2 2025"],
      series: [
        ["Lyon", [4.1, 3.8, 3.5, 3.2, 3.0, 2.8]],
        ["Porto", [3.9, 3.6, 3.4, 3.3, 3.1, 2.9]],
        ["Gdansk", [4.4, 4.2, 4.3, 4.0, 3.8, 3.6]],
        ["Leeds", [5.2, 5.0, 4.6, 4.4, 4.1, null]],
      ],
      target: 3.5,
      targetName: "scrap target",
      better: "down",
      focus: "Leeds",
    })
    const heights = ["Lyon", "Porto", "Gdansk", "Leeds"].map((plant) => plants.at(`Trend: ${plant}`).y)
    expect(new Set(heights).size).toBe(1)
    expect(plants.problems()).toEqual([])
  })

  it("wraps a long figure name under the number without changing the number's size", () => {
    const long = drawn("kpi-with-trend", {
      series: [
        ["Europe, the Middle East and Africa excluding Turkey", delivered.europe],
        ["North America", delivered.north],
        ["Asia-Pacific", delivered.pacific],
      ],
      focus: "",
    })
    const plain = drawn("kpi-with-trend", {})
    const first = "Europe, the Middle East and Africa excluding Turkey"
    expect(long.text(`Number: ${first}`).spans).toEqual(plain.text("Number: North America").spans)
    expect(long.at(`Trend: ${first}`).x).toBeCloseTo(long.at(`Number: ${first}`).x, 0)
    expect(long.at(`Name: ${first}`).h).toBeGreaterThan(plain.at("Name: North America").h)
    expect(long.at(`Number: ${first}`).h).toBe(plain.at("Number: North America").h)
    expect(long.problems()).toEqual([])
  })

  it("holds its number inside the card's range in every style and format", () => {
    for (const { theme, id } of styles)
      for (const format of formats) {
        const sizes = layersOf("kpi-with-trend", theme, format)
          .filter(isText)
          .filter(({ name }) => name.startsWith("Number"))
          .map(({ fontSize }) => fontSize)
        expect(sizes, `${id} ${format.name}`).toHaveLength(3)
        for (const size of sizes) expect(size, `${id} ${format.name}`).toBeGreaterThanOrEqual(64.1)
        for (const size of sizes) expect(size, `${id} ${format.name}`).toBeLessThanOrEqual(100.1)
      }
  })

  it("notes a two-point trend, long histories and more than four figures, and draws them", () => {
    expect(notesOf(() => drawn("kpi-with-trend", {}))).toEqual([])
    const weeks = Array.from({ length: 96 }, (_, at) => `Week ${String(at + 1)}`)
    const figures = (count: number) => ({
      ...one,
      series: Array.from({ length: count }, (_, at) => [`Region ${String(at + 1)}`, delivered.north]),
    })
    for (const [props, field, said] of [
      [{ ...one, periods: ["Q1 2025", "Q2 2025"], series: [["Europe", [90, 91]]] }, "series", '"Europe" has 2 values'],
      [
        { ...one, periods: weeks, series: [["Europe", weeks.map((_, at) => 40.13 + ((at * 7.31) % 11))]] },
        "periods",
        "96 periods are more than the 48",
      ],
      [figures(5), "series", "5 figures are more than the 4"],
      [figures(6), "series", "6 figures are more than the 4"],
    ] as const) {
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("kpi-with-trend", props)))).toEqual([
        { field, code: "block-count", note: expect.stringContaining(said) },
      ])
      expect(chart!.problems(), said).toEqual([])
    }
    expect(() => drawn("kpi-with-trend", figures(12))).toThrow(expect.objectContaining({ field: "box" }))
  })

  it("calls a flat history no change, not a fall", () => {
    const flat = drawn("kpi-with-trend", { ...one, periods: ["Q1", "Q2"], series: [["Europe", [90, 90]]] })
    expect(flat.text("Run: Europe").chars).toBe("No significant change since Q1")
  })

  it("refuses one period, a series with one point, a short series and an unknown focus", () => {
    expect(() => drawn("kpi-with-trend", { ...one, periods: ["Q2 2025"] })).toThrow(
      /periods must be a list of 2 to 96 different periods, oldest first; two make a two-point comparison: use the kpi block, or the share box for a share of a whole/,
    )
    expect(() =>
      drawn("kpi-with-trend", {
        ...one,
        series: [["Europe", delivered.europe.map((value, at) => (at > 0 ? null : value))]],
      }),
    ).toThrow(/kpi-with-trend: give each series at least two values/)
    expect(() => drawn("kpi-with-trend", { ...one, series: [["Europe", [90, 91, 92]]] })).toThrow(
      /kpi-with-trend: give each series one value per period, 10 values/,
    )
    expect(() => drawn("kpi-with-trend", { target: "95" })).toThrow(
      /kpi-with-trend: target must be a number every figure is measured against, or null for none/,
    )
    expect(() => drawn("kpi-with-trend", { focus: "Latin America" })).toThrow(
      /kpi-with-trend: focus must be "" or one of "North America"/,
    )
  })
})
