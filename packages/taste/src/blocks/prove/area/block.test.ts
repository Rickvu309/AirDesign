import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { accent, bold, bottom, drawn, middle, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

type Run = readonly { readonly x: number; readonly y: number }[]

const runsOf = (d: string): readonly Run[] =>
  d
    .split("M")
    .filter((run) => run.trim() !== "")
    .map((run) => [...run.matchAll(/(-?[\d.e-]+) (-?[\d.e-]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) })))

const pathOf = (chart: ReturnType<typeof drawn>, layer: string) =>
  (doom.propOf(chart.node(layer)!, "geometry") as { d: string }).d

const online = [1.2, 1.6, 2.1, 2.7, 4.3, 4.9, 5.2, 5.6, 6.1, 6.6]
const stores = [7.4, 7.5, 7.5, 7.4, 5.8, 6.4, 6.8, 7.0, 7.1, 7.2]
const phone = [1.4, 1.3, 1.3, 1.2, 1.4, 1.2, 1.1, 1.0, 0.9, 0.8]
const years = Array.from({ length: 10 }, (_, i) => String(2016 + i))
const channels = ["Online", "Stores", "Phone"]

describe("the area block", () => {
  it("stacks each series on the one below from the zero line, the focus on the baseline in the accent", () => {
    const chart = drawn("area", {})
    const layers = channels.map((name) => runsOf(pathOf(chart, `Area: ${name}`)))
    expect(layers.map((runs) => runs.length)).toEqual([1, 1, 1])
    const [first, second, third] = layers
    const top = (values: readonly number[], below: readonly number[]) =>
      values.map((value, i) => 1 - (value + below[i]!) / 15)
    const zero = online.map(() => 0)
    const onlineTop = top(online, zero)
    const storesTop = top(stores, online)
    const phoneTop = top(
      phone,
      online.map((value, i) => value + stores[i]!),
    )
    const edges = (run: Run) => ({
      across: run.slice(0, 10).map(({ x }) => x),
      upper: run.slice(0, 10).map(({ y }) => y),
      lower: run
        .slice(10)
        .map(({ y }) => y)
        .toReversed(),
    })
    const base = edges(first![0]!)
    expect(base.across).toEqual(years.map((_, i) => i / 9))
    base.upper.forEach((y, i) => expect(y).toBeCloseTo(onlineTop[i]!))
    base.lower.forEach((y) => expect(y).toBeCloseTo(1))
    const middleLayer = edges(second![0]!)
    middleLayer.upper.forEach((y, i) => expect(y).toBeCloseTo(storesTop[i]!))
    middleLayer.lower.forEach((y, i) => expect(y).toBeCloseTo(onlineTop[i]!))
    edges(third![0]!).upper.forEach((y, i) => expect(y).toBeCloseTo(phoneTop[i]!))
    expect(chart.fill("Area: Online")).toEqual(accent)
    expect(chart.opacity("Area: Online")).toBeUndefined()
    expect(doom.propOf(chart.node("Area: Stores")!, "strokes")).toEqual([
      { kind: "solid", color: { var: "background" } },
    ])
    expect(doom.propOf(chart.node("Area: Online")!, "strokes")).toEqual([])
    expect(chart.order("Area: Online")).toBeLessThan(chart.order("Area: Stores"))
    expect(chart.problems()).toEqual([])
  })

  it("backs the neutral layers so gridlines do not show through their tints", () => {
    const chart = drawn("area", {})
    for (const [name, opacity] of [
      ["Stores", 0.4],
      ["Phone", 0.3],
    ] as const) {
      const layer = `Area: ${name}`
      expect(doom.propOf(chart.node(layer)!, "fills")).toEqual([
        { kind: "solid", color: { var: "background" } },
        { kind: "solid", color: { var: "text" }, opacity },
      ])
      expect(chart.opacity(layer)).toBeUndefined()
    }
  })

  it("draws round ticks from zero with gridlines, a zero line and every year below the plot", () => {
    const chart = drawn("area", {})
    const area = chart.at("Area: Online")
    expect([1, 2, 3, 4].map((at) => chart.text(`Tick ${String(at)}`).chars)).toEqual(["0", "5", "10", "15"])
    expect(chart.has("Gridline 1")).toBe(false)
    for (const at of [2, 3, 4]) {
      const share = (at - 1) / 3
      expect(middle(chart.at(`Gridline ${String(at)}`))).toBeCloseTo(area.y + area.h * (1 - share))
      expect(right(chart.at(`Tick ${String(at)}`))).toBeCloseTo(area.x)
    }
    expect(chart.at("Zero line").y).toBeCloseTo(bottom(area))
    expect(years.map((year) => chart.text(`Period: ${year}`).chars)).toEqual(years)
    expect(years.toSorted((a, b) => chart.at(`Period: ${a}`).x - chart.at(`Period: ${b}`).x)).toEqual(years)
    expect(chart.at("Period: 2016").y).toBeGreaterThanOrEqual(bottom(area))
  })

  it("names each layer at the right end, beside the middle of its last value, the focus in bold", () => {
    const chart = drawn("area", {})
    const area = chart.at("Area: Online")
    const middles = [online[9]! / 2, online[9]! + stores[9]! / 2, online[9]! + stores[9]! + phone[9]! / 2]
    expect(channels.map((name) => chart.text(`Label: ${name}`).chars)).toEqual(channels)
    middles.forEach((value, k) => {
      const name = chart.at(`Label: ${channels[k]!}`)
      expect(middle(name)).toBeCloseTo(area.y + area.h * (1 - value / 15))
      expect(name.x).toBeCloseTo(right(area))
    })
    expect(bold(chart.text("Label: Online"))).toBe(true)
    expect(bold(chart.text("Label: Stores"))).toBe(false)
  })

  it("names only the thin layers that would collide in a key above the plot, the rest at their right end", () => {
    const thin = {
      series: [
        ["Online", online],
        ["Stores", stores],
        ["Phone", phone.map((value) => value / 4)],
        ["Mail order", phone.map((value) => value / 5)],
      ],
    }
    for (const style of ["clinical", "consulting", "editorial", "midnight", "neutral", "technical"]) {
      const chart = drawn("area", thin, style)
      expect(chart.problems(), style).toEqual([])
      const area = chart.at("Area: Online")
      for (const name of ["Online", "Stores"]) {
        expect(chart.has(`Key: ${name}`), style).toBe(false)
        expect(chart.at(`Label: ${name}`).x, style).toBeCloseTo(right(area))
      }
      const keyed = ["Phone", "Mail order"].filter((name) => chart.has(`Key: ${name}`))
      expect(keyed.length, style).toBeGreaterThan(0)
      expect(
        keyed.toSorted((a, b) => chart.at(`Key: ${a}`).x - chart.at(`Key: ${b}`).x),
        style,
      ).toEqual(["Mail order", "Phone"].filter((name) => keyed.includes(name)))
      expect(bottom(chart.at("Key")), style).toBeLessThan(chart.at("Plot").y)
      expect(chart.text("Label: Mail order").chars, style).toBe("Mail order")
      expect(chart.has("Key: Mail order"), style).toBe(true)
      const tint = doom.propOf(chart.node("Area: Mail order")!, "fills")?.at(-1)
      expect(tint, style).toEqual({
        ...chart.fill("Swatch: Mail order"),
        opacity: chart.opacity("Swatch: Mail order"),
      })
    }
    expect(drawn("area", {}).has("Key")).toBe(false)
  })

  it("puts the focus on the baseline and Other on top whatever order the series come in", () => {
    const chart = drawn("area", {
      series: [
        ["Other", phone],
        ["Stores", stores],
        ["Online", online],
      ],
      focus: "Stores",
    })
    const upward = ["Other", "Stores", "Online"].toSorted(
      (a, b) => middle(chart.at(`Label: ${b}`)) - middle(chart.at(`Label: ${a}`)),
    )
    expect(upward).toEqual(["Stores", "Online", "Other"])
    expect(chart.fill("Area: Stores")).toEqual(accent)
    expect(chart.order("Area: Stores")).toBeLessThan(chart.order("Area: Online"))
  })

  it("draws one series as an accent tint with a line along its top, the first series on the baseline when no focus is given", () => {
    const chart = drawn("area", { series: [["Orders", online]], focus: "" })
    expect(chart.fill("Area: Orders")).toEqual(accent)
    expect(chart.opacity("Area: Orders")).toBe(0.2)
    expect(doom.propOf(chart.node("Top line")!, "strokes")).toEqual([accent])
    const [line] = runsOf(pathOf(chart, "Top line"))
    const [filled] = runsOf(pathOf(chart, "Area: Orders"))
    expect(line).toEqual(filled!.slice(0, 10))
    expect(chart.order("Top line")).toBeGreaterThan(chart.order("Area: Orders"))
    expect(chart.text("Label: Orders").chars).toBe("Orders")
    expect(chart.problems()).toEqual([])
  })

  it("breaks every layer at a missing period, never joining across it, and says why in the note", () => {
    const gap = online.map((value, i) => (i === 4 ? null : value))
    const chart = drawn("area", {
      series: [
        ["Online", gap],
        ["Stores", stores],
      ],
      note: "2020: stores closed, no count",
    })
    for (const layer of ["Area: Online", "Area: Stores"]) {
      const runs = runsOf(pathOf(chart, layer))
      expect(
        runs.map((run) => run.map(({ x }) => Math.round(x * 9)).filter((x, i, all) => all.indexOf(x) === i)),
      ).toEqual([
        [0, 1, 2, 3],
        [5, 6, 7, 8, 9],
      ])
    }
    expect(chart.text("Note").chars.replace("\u00a0", " ")).toBe("2020: stores closed, no count")
    expect(chart.at("Note").y).toBeGreaterThan(bottom(chart.at("Period: 2016")))
    expect(chart.problems()).toEqual([])
  })

  it("notes a fifth series unless the scale is ordered, and draws up to ten in shades that alternate", () => {
    const five = ["18–24", "25–34", "35–44", "45–54", "55+"].map((name, k) => [name, online.map((v) => v + k)])
    expect(notesOf(() => drawn("area", { series: five, focus: "", scale: "ordered" }))).toEqual([])
    expect(drawn("area", { series: five, focus: "", scale: "ordered" }).has("Area: 55+")).toBe(true)
  })

  for (const count of [5, 6, 10])
    it(`notes a fifth series unless the scale is ordered, and draws up to ten in shades that alternate: ${String(count)}`, () => {
      const many = Array.from({ length: count }, (_, k) => [`Band ${String(k + 1)}`, online.map((v) => v + k)])
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("area", { series: many, focus: "" })))).toEqual([
        {
          field: "series",
          code: "block-count",
          note: expect.stringContaining(`${String(count)} series are more than the 4`),
        },
      ])
      expect(chart!.problems(), String(count)).toEqual([])
      const shades = many.map(([name]) => JSON.stringify(doom.propOf(chart!.node(`Area: ${String(name)}`)!, "fills")))
      expect(shades.every((shade, k) => k === 0 || shade !== shades[k - 1])).toBe(true)
    })

  it("refuses one period, negative values, a series of another length and an unknown focus", () => {
    expect(() => drawn("area", { periods: ["A"] })).toThrow(/area: periods must be a list of 2 to 120/)
    expect(() => drawn("area", { series: [["Online", online.map((v, i) => (i === 2 ? -1 : v))]] })).toThrow(
      /area: give values of zero or more; negative values or series that cross go to the line block/,
    )
    expect(() => drawn("area", { series: [["Online", [1, 2, 3]]] })).toThrow(
      /area: give each series one value per period, 10 values/,
    )
    expect(() => drawn("area", { focus: "Mail" })).toThrow(/area: focus must be "" or one of "Online"/)
  })

  it("notes five periods or fewer and a gap without a note, and draws them", () => {
    expect(notesOf(() => drawn("area", {}))).toEqual([])
    for (const count of [2, 5]) {
      const props = { periods: ["A", "B", "C", "D", "E"].slice(0, count), series: [["Online", online.slice(0, count)]] }
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("area", props)))).toEqual([
        {
          field: "periods",
          code: "block-count",
          note: expect.stringContaining(`${String(count)} periods are fewer than the 6`),
        },
      ])
      expect(chart!.problems(), String(count)).toEqual([])
    }
    const gap = [["Online", online.map((v, i) => (i === 2 ? null : v))]]
    let chart: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (chart = drawn("area", { series: gap })))).toEqual([
      { field: "note", code: "block-form", note: expect.stringContaining("Say in note why the value is missing") },
    ])
    expect(chart!.problems()).toEqual([])
  })

  it("draws 120 periods of long decimals in two stacked series", () => {
    const wave = (level: number) => Array.from({ length: 120 }, (_, i) => level + Math.sin(i) / 3)
    const chart = drawn("area", {
      periods: Array.from({ length: 120 }, (_, i) => `W${String(i + 1)}`),
      series: [
        ["Online", wave(5)],
        ["Stores", wave(8)],
      ],
    })
    for (const name of ["Online", "Stores"]) expect(chart.path(`Area: ${name}`).match(/[ML]/gu)).toHaveLength(240)
  })
})
