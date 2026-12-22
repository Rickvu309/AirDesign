import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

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
    down: (role: string) =>
      layers
        .filter((layer) => layer.name.startsWith(`${role}: `))
        .toSorted((a, b) => a.box.y - b.box.y)
        .map((layer) => doom.propOf(layer.node, "text")!.chars),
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
const middle = (box: Box) => box.y + box.h / 2

describe("the ranked list block", () => {
  it("runs the rows from the largest down, numbering each one from the top", () => {
    const map = drawn(cities)
    expect(map.down("Name")).toEqual(["London", "Paris", "Berlin", "Madrid", "Milan"])
    expect(map.down("Rank")).toEqual(["1", "2", "3", "4", "5"])
    expect(map.at("Bar: Paris").y).toBeGreaterThan(map.at("Bar: London").y)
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
    expect(map.down("Name").slice(0, 2)).toEqual(["Milan", "Madrid"])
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
    expect(map.down("Name")).toEqual(["London", "Berlin", "Madrid", "Milan"])
    expect(map.down("Rank")).toEqual(["1", "2", "2", "4"])
  })

  it("starts every bar at one zero line and draws its length on one shared scale", () => {
    const map = drawn(cities)
    const bars = ["London", "Paris", "Berlin", "Madrid", "Milan"].map((city) => map.at(`Bar: ${city}`))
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
    expect(["London", "Paris", "Milan"].map((city) => map.text(`Value: ${city}`))).toEqual(["412", "196", "121"])
    expect(map.text("Value: Lisbon")).toBe("n/a")
    expect(map.has("Bar: Lisbon")).toBe(false)
    expect(map.at("Value: London").x).toBeGreaterThanOrEqual(right(map.at("Bar: London")))
    expect(right(map.at("Value: London"))).toBeLessThanOrEqual(right(map.at("Bars")) + 0.01)
  })

  it("right-aligns the names against the bars in a column beside their rank, under a third of the width", () => {
    const map = drawn(cities)
    expect(["London", "Paris", "Berlin"].map((city) => map.align(`Name: ${city}`))).toEqual([
      ["right"],
      ["right"],
      ["right"],
    ])
    expect(right(map.at("Name: London"))).toBeCloseTo(right(map.at("Name: Milan")))
    expect(map.at("Rank: London").x).toBeCloseTo(map.at("Rank: Milan").x)
    expect(right(map.at("Name: London"))).toBeLessThanOrEqual(map.at("Bar: London").x)
    expect(map.at("Bar: London").x).toBeCloseTo(map.at("Bar: Milan").x)
    expect((map.at("Bar: London").x - map.at("Rows").x) / map.at("Rows").w).toBeLessThan(1 / 3)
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
    const greater = "Greater London and the South East"
    expect(map.at(`Name: ${greater}`).h).toBeGreaterThan(map.at("Name: Paris").h)
    expect(middle(map.at("Bar: Paris")) - middle(map.at(`Bar: ${greater}`))).toBeGreaterThan(
      middle(map.at("Bar: Berlin")) - middle(map.at("Bar: Paris")),
    )
    expect(map.at(`Bar: ${greater}`).x).toBeCloseTo(map.at("Bar: Berlin").x)
    expect(map.at(`Bar: ${greater}`).h).toBeCloseTo(map.at("Bar: Berlin").h)
    expect(map.at("Bar: Paris").x).toBeGreaterThan(drawn(cities).at("Bar: Paris").x)
    expect(map.problems()).toEqual([])
  })

  it("puts a Rest row last, after a wider gap, with no rank of its own", () => {
    const map = drawn({
      ...cities,
      rows: [...cities.rows, ["Rest of Europe", 288]],
      subtitle: "Top 5 of 86 European cities by store sales, FY26, $M",
    })
    expect(map.down("Name").at(-1)).toBe("Rest of Europe")
    expect(map.has("Rank: Rest of Europe")).toBe(false)
    const pitch = map.at("Name: Berlin").y - map.at("Name: Paris").y
    expect(map.at("Name: Rest of Europe").y - map.at("Name: Milan").y).toBeGreaterThan(pitch)
    expect(map.at("Bar: Rest of Europe").x).toBeCloseTo(map.at("Bar: London").x)
    expect(map.problems()).toEqual([])
  })

  it("lights the row the title names and leaves every other row in one neutral colour", () => {
    const map = drawn(cities)
    expect(map.fill("Bar: London")).toMatchObject({ color: { var: "accent1" } })
    expect(map.fill("Bar: Paris")).toMatchObject({ color: { var: "text" } })
    expect(map.fill("Bar: Paris")).toEqual(map.fill("Bar: Milan"))
    expect(map.fill("Rank: London")).toMatchObject({ color: { var: "accent1" } })
    expect(map.fill("Rank: Paris")).toEqual(map.fill("Rank: Milan"))
    expect(map.fill("Rank: Paris")).not.toEqual(map.fill("Rank: London"))
  })

  it("draws its default top ten inside a slide's body, at a pitch and bar thickness its card allows", () => {
    const map = drawn({})
    const pitch = map.at("Bar: Paris").y - map.at("Bar: London").y
    const bar = map.at("Bar: London").h
    expect(map.text("Value: Copenhagen")).toBe("47")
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
    const unit = map.at("Bar: London").w / 412
    expect(map.at("Bar: Paris").w).toBeCloseTo(196 * unit)
    expect(map.at("Bar: Copenhagen").w).toBeCloseTo(47 * unit)
    expect(right(map.at("Value: London"))).toBeLessThanOrEqual(right(map.at("Bars")) + 0.01)
  })

  it("notes more than eleven rows, and draws them while they fit", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    for (const count of [12, 13]) {
      const rows = Array.from({ length: count }, (_, at) => [`City ${String(at + 1)}`, 100 - at])
      let list: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (list = drawn({ title: "", subtitle: "", rows, focus: "" })))).toEqual([
        { field: "rows", code: "block-count", note: expect.stringContaining(`${String(count)} rows are more`) },
      ])
      expect(list!.problems(), String(count)).toEqual([])
    }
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
    [{ rows: Array.from({ length: 22 }, (_, at) => [`City ${String(at + 1)}`, 100 - at]), focus: "" }, "box", "height"],
    [{ focus: "Lisbon" }, "focus", "London"],
    [
      {
        rows: Array.from({ length: 10 }, (_, at) => [
          `City ${String(at + 1)} and the whole of its wider metropolitan region`,
          100 - at,
        ]),
        focus: "",
      },
      "box",
      "body",
    ],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("ranked-list", { ...cities, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })
})
