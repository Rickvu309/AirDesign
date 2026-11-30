import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "./index.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object, room?: { readonly w: number }) {
  const placed = block("ranked-list", props, { theme, size, ...(room === undefined ? {} : { room }) })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers: Drawn[] = []
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.push({ name: doom.propOf(stored, "name") ?? "", box, node: stored })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const one = (name: string) => {
    const found = layers.filter((layer) => layer.name === name)
    expect(
      found.map(({ name: each }) => each),
      name,
    ).toEqual([name])
    return found[0]!
  }
  return {
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    align: (name: string) => doom.propOf(one(name).node, "text")!.paras.map((para) => para.align ?? "left"),
    fill: (name: string) => doom.propOf(one(name).node, "fills")?.[0],
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const cities = {
  title: "London brings in twice the sales of any other city",
  subtitle: "Top 5 of 86 European cities by store sales, FY26, $M",
  rows: [
    ["Berlin", 174],
    ["London", 412],
    ["Madrid", 138],
    ["Paris", 196],
    ["Milan", 121],
  ],
  focus: "London",
}

const right = (box: Box) => box.x + box.w

describe("the ranked list block", () => {
  it("runs the rows from the largest down, numbering each one from the top", () => {
    const map = drawn(cities)
    expect([1, 2, 3, 4, 5].map((at) => map.text(`Name ${String(at)}`))).toEqual([
      "London",
      "Paris",
      "Berlin",
      "Madrid",
      "Milan",
    ])
    expect([1, 2, 3, 4, 5].map((at) => map.text(`Rank ${String(at)}`))).toEqual(["1", "2", "3", "4", "5"])
    expect(map.at("Item 2").y).toBeGreaterThan(map.at("Item 1").y)
    expect(map.problems()).toEqual([])
  })

  it("ranks the smallest first when a lower value is better", () => {
    const map = drawn({
      ...cities,
      title: "Milan answers fastest",
      subtitle: "Top 5 of 86 European cities by answer time, FY26, hours, lower is better",
      order: "least first",
      focus: "Milan",
    })
    expect([1, 2].map((at) => map.text(`Name ${String(at)}`))).toEqual(["Milan", "Madrid"])
  })

  it("gives tied items one rank and orders them by name", () => {
    const map = drawn({
      ...cities,
      rows: [
        ["Madrid", 174],
        ["London", 412],
        ["Berlin", 174],
        ["Milan", 121],
      ],
      focus: "",
    })
    expect([1, 2, 3, 4].map((at) => map.text(`Name ${String(at)}`))).toEqual(["London", "Berlin", "Madrid", "Milan"])
    expect([1, 2, 3, 4].map((at) => map.text(`Rank ${String(at)}`))).toEqual(["1", "2", "2", "4"])
  })

  it("starts every bar at one zero line and draws its length on one shared scale", () => {
    const map = drawn(cities)
    const bars = [1, 2, 3, 4, 5].map((at) => map.at(`Bar ${String(at)}`))
    expect(new Set(bars.map(({ x }) => x.toFixed(2))).size).toBe(1)
    const unit = bars[0]!.w / 412
    expect(bars[1]!.w).toBeCloseTo(196 * unit)
    expect(bars[4]!.w).toBeCloseTo(121 * unit)
    expect(new Set(bars.map(({ h }) => h.toFixed(2))).size).toBe(1)
  })

  it("prints every value at its bar's end, and n/a with no bar where there is no value", () => {
    const map = drawn({
      ...cities,
      rows: [...cities.rows, ["Lisbon", null]],
      subtitle: "Top 6 of 86 European cities by store sales, FY26, $M",
    })
    expect([1, 2, 5].map((at) => map.text(`Value ${String(at)}`))).toEqual(["412", "196", "121"])
    expect(map.text("Value 6")).toBe("n/a")
    expect(map.has("Bar 6")).toBe(false)
    expect(map.at("Value 1").x).toBeGreaterThanOrEqual(right(map.at("Bar 1")))
    expect(right(map.at("Value 1"))).toBeLessThanOrEqual(right(map.at("Track 1")) + 0.01)
  })

  it("right-aligns the names against the bars in a column beside their rank, under a third of the width", () => {
    const map = drawn(cities)
    expect([1, 2, 3].map((at) => map.align(`Name ${String(at)}`))).toEqual([["right"], ["right"], ["right"]])
    expect(right(map.at("Name 1"))).toBeCloseTo(right(map.at("Name 5")))
    expect(map.at("Rank 1").x).toBeCloseTo(map.at("Rank 5").x)
    expect(right(map.at("Name 1"))).toBeLessThanOrEqual(map.at("Track 1").x)
    expect(map.at("Track 1").x).toBeCloseTo(map.at("Track 5").x)
    expect((map.at("Track 1").x - map.at("Rows").x) / map.at("Rows").w).toBeLessThan(1 / 3)
  })

  it("wraps a long name on its word boundaries and grows that row, keeping the bars on one scale", () => {
    const map = drawn({
      ...cities,
      rows: [
        ["Greater London and the South East", 412],
        ["Paris", 196],
        ["Berlin", 174],
      ],
      focus: "",
    })
    expect(map.at("Name 1").h).toBeGreaterThan(map.at("Name 2").h)
    expect(map.at("Item 2").y - map.at("Item 1").y).toBeGreaterThan(map.at("Item 3").y - map.at("Item 2").y)
    expect(map.at("Bar 1").x).toBeCloseTo(map.at("Bar 3").x)
    expect(map.at("Bar 1").h).toBeCloseTo(map.at("Bar 3").h)
    expect(map.problems()).toEqual([])
  })

  it("puts a Rest row last, after a wider gap, with no rank of its own", () => {
    const map = drawn({
      ...cities,
      rows: [...cities.rows, ["Rest of Europe", 288]],
      subtitle: "Top 5 of 86 European cities by store sales, FY26, $M",
    })
    expect(map.text("Name 6")).toBe("Rest of Europe")
    expect(map.has("Rank 6")).toBe(false)
    const pitch = map.at("Name 3").y - map.at("Name 2").y
    expect(map.at("Name 6").y - map.at("Name 5").y).toBeGreaterThan(pitch)
    expect(map.at("Bar 6").x).toBeCloseTo(map.at("Bar 1").x)
    expect(map.problems()).toEqual([])
  })

  it("lights the row the title names and leaves every other row in one neutral colour", () => {
    const map = drawn(cities)
    expect(map.fill("Bar 1")).toMatchObject({ color: { var: "accent1" } })
    expect(map.fill("Bar 2")).toMatchObject({ color: { var: "text" } })
    expect(map.fill("Bar 2")).toEqual(map.fill("Bar 5"))
    expect(map.fill("Rank 1")).toMatchObject({ color: { var: "accent1" } })
    expect(map.fill("Rank 2")).toEqual(map.fill("Rank 5"))
    expect(map.fill("Rank 2")).not.toEqual(map.fill("Rank 1"))
  })

  it("draws its default top ten inside a slide's body, at a pitch and bar thickness its card allows", () => {
    const map = drawn({})
    const pitch = map.at("Item 2").y - map.at("Item 1").y
    const bar = map.at("Bar 1").h
    expect(map.text("Value 10")).toBe("47")
    expect(pitch / 24).toBeGreaterThanOrEqual(1.59)
    expect(pitch / 24).toBeLessThanOrEqual(3.32)
    expect(bar / pitch).toBeGreaterThanOrEqual(0.55)
    expect(bar / pitch).toBeLessThanOrEqual(0.73)
    expect(map.at("Ranked list").h).toBeLessThanOrEqual(680)
    expect(map.problems()).toEqual([])
  })

  it("keeps the whole words and one scale at its minimum width, leaving room for the longest bar's value", () => {
    const map = drawn({}, { w: 624 })
    expect(map.problems()).toEqual([])
    const unit = map.at("Bar 1").w / 412
    expect(map.at("Bar 2").w).toBeCloseTo(196 * unit)
    expect(map.at("Bar 10").w).toBeCloseTo(47 * unit)
    expect(right(map.at("Value 1"))).toBeLessThanOrEqual(right(map.at("Track 1")) + 0.01)
  })

  it.each([
    [
      {
        rows: [
          ["Berlin", 174],
          ["London", -412],
        ],
      },
      "rows",
      "bar",
    ],
    [{ rows: Array.from({ length: 12 }, (_, at) => [`City ${String(at + 1)}`, 100 - at]), focus: "" }, "rows", "Rest"],
    [{ focus: "Lisbon" }, "focus", "London"],
    [
      {
        rows: Array.from({ length: 10 }, (_, at) => [
          `City ${String(at + 1)} and the whole of its wider metropolitan region`,
          100 - at,
        ]),
        focus: "",
      },
      "rows",
      "body",
    ],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("ranked-list", { ...cities, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })
})
