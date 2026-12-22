import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { spread } from "./block.js"
import { block, formats, problemRules, styles } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object) {
  const placed = block("slope", props, { theme, size })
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
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars.replace(/\s/gu, " "),
    node: (name: string) => one(name).node,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const middle = (box: Box) => box.y + box.h / 2

describe("the slope block", () => {
  it("joins each item's two values with one straight line and prints both ends", () => {
    const map = drawn({})
    expect(map.text("Start label: App")).toBe("62%")
    expect(map.text("End label: App")).toBe("81% App")
    expect(doom.propOf(map.node("Line: App"), "geometry")).toMatchObject({ kind: "path" })
    expect(middle(map.at("End: App"))).toBeLessThan(middle(map.at("Start: App")))
    expect(middle(map.at("End: Branch"))).toBeGreaterThan(middle(map.at("Start: Branch")))
    expect(map.text("Period: 2023")).toBe("2023")
    expect(map.text("Period: 2025")).toBe("2025")
    expect(map.at("Period: 2023").x).toBeLessThan(map.at("Period: 2025").x)
    expect(map.problems()).toEqual([])
  })

  it("places both ends on one shared scale", () => {
    const map = drawn({})
    const unit = (middle(map.at("Start: Chat")) - middle(map.at("End: App"))) / (81 - 48)
    expect(middle(map.at("Start: Branch")) - middle(map.at("End: App"))).toBeCloseTo((81 - 78) * unit, 1)
    expect(middle(map.at("End: Phone")) - middle(map.at("End: App"))).toBeCloseTo((81 - 66) * unit, 1)
  })

  it("draws the lines the title names in colour and the rest in grey", () => {
    const map = drawn({})
    const color = (name: string) => doom.propOf(map.node(name), "strokes")?.[0]
    expect(color("Line: App")).toEqual(color("Line: Branch"))
    expect(color("Line: Phone")).not.toEqual(color("Line: App"))
    expect(doom.propOf(map.node("Line: Phone"), "opacity")).toBeLessThan(1)
  })

  it("keeps end labels in value order and apart, with a short leader when one moves far", () => {
    const close = drawn({
      rows: [
        ["North", [40, 60]],
        ["South", [42, 59.5]],
        ["East", [44, 59]],
        ["West", [46, 20]],
        ["Centre", [48, 30]],
      ],
      focus: ["North"],
    })
    expect(close.down("End label")).toEqual(["North", "South", "East", "Centre", "West"])
    const ends = ["North", "South", "East"].map((name) => close.at(`End label: ${name}`))
    expect(ends[1]!.y).toBeGreaterThanOrEqual(ends[0]!.y + ends[0]!.h - 0.01)
    expect(ends[2]!.y).toBeGreaterThanOrEqual(ends[1]!.y + ends[1]!.h - 0.01)
    expect(close.has("End leader: East")).toBe(true)
    expect(close.has("End leader: North")).toBe(false)
    expect(close.problems()).toEqual([])
  })

  it("spreads labels within the scale and keeps their order", () => {
    const placed = spread(
      [
        { key: "a", value: 10, at: 0 },
        { key: "b", value: 10, at: 1 },
        { key: "c", value: 0, at: 2 },
      ],
      2,
      0,
      10,
    )
    expect([...placed.entries()]).toEqual([
      ["a", 10],
      ["b", 8],
      ["c", 0],
    ])
    expect(
      spread(
        [
          { key: "a", value: 0, at: 0 },
          { key: "b", value: 0, at: 1 },
        ],
        2,
        0,
        10,
      ).get("b"),
    ).toBe(0)
  })

  it("keeps a line with a missing end: the known point, n/a at the other end, no line", () => {
    const map = drawn({
      rows: [
        ["App", [62, 81]],
        ["Branch", [78, 74]],
        ["Chat", [null, 69]],
      ],
      focus: [],
      note: "Chat: launched in 2024",
    })
    expect(map.has("Line: Chat")).toBe(false)
    expect(map.has("Start: Chat")).toBe(false)
    expect(map.text("Start label: Chat")).toBe("n/a")
    expect(map.text("End label: Chat")).toBe("69% Chat")
    expect(map.problems()).toEqual([])
  })

  it("refuses three values, a line with no value and a focus naming no line", () => {
    expect(() =>
      drawn({
        rows: [
          ["App", [1, 2, 3]],
          ["Web", [2, 3, 4]],
        ],
        focus: [],
      }),
    ).toThrow(/line block/)
    expect(() => drawn({ focus: ["Fax"] })).toThrow(/not a line/)
    expect(() =>
      drawn({
        rows: [
          ["App", [null, null]],
          ["Web", [2, 3]],
        ],
        focus: [],
      }),
    ).toThrow(/at least one value/)
  })

  it("notes a gap with no reason and five lines with nothing in focus, and draws them", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    const gap = {
      rows: [
        ["App", [null, 2]],
        ["Web", [2, 3]],
      ],
      focus: [],
    }
    let map: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (map = drawn(gap)))).toEqual([
      { field: "note", code: "block-form", note: expect.stringContaining("Say in note why") },
    ])
    expect(map!.text("Start label: App")).toBe("n/a")
    expect(map!.problems()).toEqual([])
    expect(notesOf(() => (map = drawn({ focus: [] })))).toEqual([
      { field: "focus", code: "block-form", note: expect.stringMatching(/^5 lines in one colour.*Name in focus/) },
    ])
    expect(map!.problems()).toEqual([])
  })

  const lines = (count: number) =>
    Array.from({ length: count }, (_, i) => [`Line ${String(i + 1)}`, [(i * 37) % 101, (i * 53) % 89]])

  const focus = ["Line 1"]

  it("notes one line, more than fifteen lines and more than four in focus, and refuses only labels that collide", () => {
    expect(() => drawn({ rows: lines(30), focus })).toThrow(/slope: at \d+ px wide .* overlaps/)
    const lit = lines(12)
      .slice(0, 8)
      .map(([name]) => name)
    let map: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (map = drawn({ rows: lines(12), focus: lit })))).toEqual([
      { field: "focus", code: "block-count", note: expect.stringContaining("8 lines in focus are more than the 4") },
    ])
    expect(map!.problems()).toEqual([])
  })

  for (const count of [1, 16, 20])
    it(`notes one line, more than fifteen lines and more than four in focus, and refuses only labels that collide: ${String(count)}`, () => {
      let map: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (map = drawn({ rows: lines(count), focus })))).toEqual([
        {
          field: "rows",
          code: "block-count",
          note: expect.stringContaining(count === 1 ? "this one has 1" : `${String(count)} lines are more than the 15`),
        },
      ])
      expect(map!.down("Line")).toHaveLength(count)
      expect(map!.problems(), String(count)).toEqual([])
    })
})
