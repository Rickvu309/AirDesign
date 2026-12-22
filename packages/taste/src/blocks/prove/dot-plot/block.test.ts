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
  const placed = block("dot-plot", props, { theme, size, ...(room === undefined ? {} : { room }) })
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
        .map((layer) => layer.name.slice(role.length + 2)),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    node: (name: string) => one(name).node,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const middle = (box: Box) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })
const right = (box: Box) => box.x + box.w

const twoGroups = {
  title: "Women hold less in every asset band than men",
  subtitle: "Median retirement savings by investable assets, women and men, 2024, $k",
  dots: ["Women", "Men"],
  rows: [
    ["Under $50k", [8, 12]],
    ["$50k to $250k", [61, 74]],
    ["$250k to $1M", [212, 268]],
  ],
  join: "gap",
  order: "given",
  focus: "",
  suffix: "",
}

describe("the dot plot block", () => {
  it("runs the rows from the highest later value down, each on its own row of one pitch", () => {
    const map = drawn({})
    expect(map.down("Name")).toEqual(["United Kingdom", "Poland", "Germany", "Netherlands", "France", "Spain", "Italy"])
    const rows = map.down("Row").map((key) => map.at(`Row: ${key}`))
    expect(new Set(rows.map(({ h }) => h.toFixed(2))).size).toBe(1)
    rows.forEach((row, i) => {
      const dot = middle(map.at(`Second: ${map.down("Row")[i]!}`))
      expect(dot.y).toBeCloseTo(row.y + row.h / 2, 1)
    })
    expect(map.problems()).toEqual([])
  })

  it("places every dot on one shared scale that need not start at zero", () => {
    const map = drawn({})
    const at = (layer: string) => middle(map.at(layer)).x
    const unit = (at("Second: United Kingdom") - at("First: Italy")) / (31 - 7)
    expect(at("Second: Poland") - at("First: Italy")).toBeCloseTo((27 - 7) * unit, 1)
    expect(at("First: Poland") - at("First: Italy")).toBeCloseTo((9 - 7) * unit, 1)
  })

  it("prints regular value ticks below the rows on the dots' shared scale", () => {
    const map = drawn({
      rows: [
        ["Brazil", [26, 51]],
        ["India", [18, 37]],
        ["Turkey", [12, 24]],
      ],
      focus: "",
    })
    const ticks = ["Tick 1", "Tick 2", "Tick 3"]
    expect(ticks.map(map.text)).toEqual(["10%", "20%", "30%"])
    const [start, next, third] = ticks.map((tick) => middle(map.at(tick)).x)
    const step = next! - start!
    expect(third! - next!).toBeCloseTo(step)
    expect(middle(map.at("First: Brazil")).x).toBeCloseTo(start! + step * 1.6)
    const axis = map.at("Value axis")
    expect(axis.y).toBeGreaterThan(middle(map.at("Second: Turkey")).y)
    expect(map.at("Tick 1").y).toBeGreaterThanOrEqual(axis.y + axis.h)
    expect(map.problems()).toEqual([])
  })

  it("draws the earlier dot as a ring, the later as a solid dot, and names both beside the first pair", () => {
    const map = drawn({})
    expect(doom.propOf(map.node("First: Spain"), "fills")).toEqual([])
    expect(doom.propOf(map.node("Second: Spain"), "fills")).not.toEqual([])
    expect(map.text("Series: FY21")).toBe("FY21: 24%")
    expect(map.text("Series: FY25")).toBe("FY25: 31%")
    expect(right(map.at("Series: FY21"))).toBeLessThanOrEqual(middle(map.at("First: United Kingdom")).x)
    expect(map.at("Series: FY25").x).toBeGreaterThanOrEqual(middle(map.at("Second: United Kingdom")).x)
    expect(map.has("Key")).toBe(false)
  })

  it("keys overlapping dots when the first pair is tied", () => {
    const map = drawn({
      rows: [
        ["United Kingdom", [31, 31]],
        ["Poland", [9, 27]],
      ],
    })
    expect(map.has("Key: FY21")).toBe(true)
    expect(map.has("Key: FY25")).toBe(true)
    expect(map.has("Series: FY21")).toBe(false)
  })

  it("joins a change with an arrow from the earlier dot to the later one", () => {
    const map = drawn({})
    const geometry = doom.propOf(map.node("Change: Poland"), "geometry")
    expect(geometry).toMatchObject({ kind: "line", arrows: ["none", "triangle"] })
    expect(map.has("Gap: Poland")).toBe(false)
  })

  it("joins two groups at once with a plain line", () => {
    const map = drawn(twoGroups)
    expect(doom.propOf(map.node("Gap: $250k to $1M"), "geometry")).toMatchObject({ arrows: ["none", "none"] })
    expect(map.has("Change: $250k to $1M")).toBe(false)
    expect(map.has("Gap: Under $50k")).toBe(false)
  })

  it("prints the lower value left of its dot and the higher one right of its dot", () => {
    const map = drawn({})
    expect(map.text("Value first: Poland")).toBe("9%")
    expect(map.text("Value second: Poland")).toBe("27%")
    expect(right(map.at("Value first: Poland"))).toBeLessThanOrEqual(middle(map.at("First: Poland")).x + 0.01)
    expect(map.at("Value second: Poland").x).toBeGreaterThanOrEqual(middle(map.at("Second: Poland")).x - 0.01)
    expect(map.problems()).toEqual([])
  })

  it("puts the falling value's labels the other way round", () => {
    const map = drawn({ ...twoGroups, rows: [...twoGroups.rows, ["Over $1M", [910, 840]]], order: "given" })
    expect(right(map.at("Value second: Over $1M"))).toBeLessThanOrEqual(middle(map.at("Second: Over $1M")).x + 0.01)
    expect(map.at("Value first: Over $1M").x).toBeGreaterThanOrEqual(middle(map.at("First: Over $1M")).x - 0.01)
    expect(doom.propOf(map.node("Gap: Over $1M"), "geometry")).toMatchObject({
      start: { site: "l" },
      end: { site: "r" },
    })
  })

  it("keeps a row with a missing value: the known dot, n/a for the other, no join", () => {
    const map = drawn({
      rows: [
        ["United Kingdom", [24, 31]],
        ["Poland", [null, 27]],
        ["Germany", [15, null]],
      ],
      focus: "",
      note: "Poland: no FY21 figure; Germany: FY25 not yet audited",
    })
    expect(map.has("First: Poland")).toBe(false)
    expect(map.text("Missing: Poland")).toBe("FY21 n/a")
    expect(map.has("Change: Poland")).toBe(false)
    expect(right(map.at("Missing: Poland"))).toBeLessThanOrEqual(middle(map.at("Second: Poland")).x + 0.01)
    expect(map.text("Missing: Germany")).toBe("FY25 n/a")
    expect(map.at("Missing: Germany").x).toBeGreaterThanOrEqual(middle(map.at("First: Germany")).x - 0.01)
    expect(map.text("Note").replace(/\s/gu, " ")).toBe("Poland: no FY21 figure; Germany: FY25 not yet audited")
    expect(map.problems()).toEqual([])
  })

  it("prints a tied value once and draws no join", () => {
    const map = drawn({ ...twoGroups, rows: [...twoGroups.rows, ["Over $1M", [910, 910]]] })
    expect(map.has("Value first: Over $1M")).toBe(false)
    expect(map.text("Value second: Over $1M")).toBe("910")
    expect(map.has("Gap: Over $1M")).toBe(false)
  })

  it("orders rows by the gap when asked", () => {
    const map = drawn({ order: "gap" })
    expect(map.down("Name").slice(0, 2)).toEqual(["Poland", "United Kingdom"])
  })

  it("tightens the rows to fit twelve markets on one slide", () => {
    const markets = [
      "Austria",
      "Belgium",
      "Czechia",
      "Denmark",
      "Finland",
      "France",
      "Germany",
      "Ireland",
      "Italy",
      "Poland",
      "Spain",
      "Sweden",
    ]
    const map = drawn({
      rows: markets.map((market, i) => [market, [8 + i, 12 + i * 1.5]]),
      focus: "Poland",
    })
    expect(map.at("Row: Austria").h).toBeLessThan(drawn({}).at("Row: Poland").h)
    expect(map.problems()).toEqual([])
  })

  it("refuses rows whose value count does not match the dots, and a row with no value", () => {
    expect(() =>
      drawn({
        rows: [
          ["Poland", [9, 27, 30]],
          ["Spain", [8, 14, 15]],
        ],
      }),
    ).toThrow(/give each row 2 values/)
    expect(() =>
      drawn({
        rows: [
          ["Poland", [null, null]],
          ["Spain", [8, 14]],
        ],
        note: "x",
      }),
    ).toThrow(/at least one value/)
    expect(() => drawn({ dots: ["2019", "2022", "2025"] })).toThrow(/dots must be/)
  })

  it("refuses more rows than fit a slide, naming what to do", () => {
    const many = Array.from({ length: 20 }, (_, i) => [`Store ${String(i + 1)}`, [10 + i, 14 + i]])
    expect(() => drawn({ rows: many, focus: "" })).toThrow(/Split the rows/)
  })

  it("notes one row and a value missing without a note, and draws them", () => {
    const noted = (props: object) => {
      let map: ReturnType<typeof drawn> | undefined
      const notes = notesOf(() => (map = drawn(props)))
      expect(map!.problems()).toEqual([])
      return notes
    }
    expect(noted({})).toEqual([])
    expect(noted({ rows: [["Poland", [9, 27]]] })).toEqual([
      { field: "rows", code: "block-count", note: expect.stringContaining("1 row is fewer than the 2") },
    ])
    expect(
      noted({
        rows: [
          ["Poland", [null, 27]],
          ["Spain", [8, 14]],
        ],
        focus: "",
      }),
    ).toEqual([{ field: "note", code: "block-form", note: expect.stringContaining("Say in note why it is missing") }])
  })
})
