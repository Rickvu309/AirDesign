import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object) {
  const placed = block("bubble", props, { theme, size })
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
    order: (role: string) =>
      layers
        .filter((layer) => layer.name.startsWith(`${role}: `) && !layer.name.endsWith(" circle"))
        .map((layer) => layer.name.slice(role.length + 2)),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars.replace(/\s/gu, " "),
    node: (name: string) => one(name).node,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const centre = (box: Box) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })
const circle = (map: ReturnType<typeof drawn>, name: string) => map.at(`Bubble: ${name} circle`)

describe("the bubble block", () => {
  it("draws each bubble's area, not its width, in proportion to its size", () => {
    const map = drawn({})
    const cloud = circle(map, "Cloud").w
    const training = circle(map, "Training").w
    expect((training / cloud) ** 2).toBeCloseTo(40 / 420, 2)
    expect(map.problems()).toEqual([])
  })

  it("places every bubble centre on one shared scale across and up", () => {
    const map = drawn({})
    const cloud = centre(circle(map, "Cloud"))
    const devices = centre(circle(map, "Devices"))
    const security = centre(circle(map, "Security"))
    const across = (cloud.x - devices.x) / (14 - 2)
    expect(security.x - devices.x).toBeCloseTo((11 - 2) * across, 1)
  })

  it("draws smaller bubbles in front of larger ones", () => {
    const map = drawn({})
    expect(map.down("Bubble").length).toBeGreaterThan(0)
    const order = map.order("Bubble")
    expect(order.indexOf("Cloud")).toBeLessThan(order.indexOf("Training"))
    expect(order.indexOf("Devices")).toBeLessThan(order.indexOf("Support"))
  })

  it("names the items the message is about above their bubbles and says what area shows", () => {
    const map = drawn({})
    expect(map.text("Name: Cloud")).toBe("Cloud 420")
    expect(map.at("Name: Cloud").y + map.at("Name: Cloud").h).toBeLessThanOrEqual(centre(circle(map, "Cloud")).y + 0.01)
    expect(map.problems()).toEqual([])
    expect(map.has("Name: Training")).toBe(false)
    expect(map.text("Key")).toBe("Bubble area shows revenue, $M; the largest, Cloud, is 420")
  })

  it("draws an item with no size as a small hollow ring and needs a note", () => {
    const items = [
      ["A", 1, 2, 10],
      ["B", 2, 3, 20],
      ["C", 3, 5, 30],
      ["D", 4, 4, null],
    ]
    let unsaid: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (unsaid = drawn({ items, named: [] })))).toEqual([
      { field: "note", code: "block-form", note: expect.stringContaining("drawn hollow") },
    ])
    expect(unsaid!.problems()).toEqual([])
    expect(() => drawn({ items: [...items, ["E", null, 3, 10]], named: [] })).toThrow(/left off/)
    const map = drawn({ items, named: ["D"], note: "D: revenue not yet reported" })
    expect(doom.propOf(map.node("Bubble: D circle"), "fills") ?? []).toEqual([])
    expect(map.problems()).toEqual([])
  })

  it("refuses a negative size, no item with a position, and a named item that is not there", () => {
    expect(() =>
      drawn({
        items: [
          ["A", 1, 2, 10],
          ["B", 2, 3, -5],
          ["C", 3, 5, 30],
        ],
        named: [],
      }),
    ).toThrow(/signed/)
    expect(() =>
      drawn({
        items: [["A", null, 2, 10]],
        named: [],
        note: "A: growth not reported",
      }),
    ).toThrow(/both positions/)
    expect(() => drawn({ named: ["Hardware"] })).toThrow(/not an item/)
  })

  it("notes one or two items and draws them, and notes labels past twelve", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    const few = [
      ["A", 5, 6, 20],
      ["B", 9, 11, 29],
    ]
    for (const count of [1, 2]) {
      let map: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (map = drawn({ items: few.slice(0, count), named: ["A"] })))).toEqual([
        { field: "items", code: "block-count", note: expect.stringContaining("fewer than the 3 a pattern needs") },
      ])
      expect(map!.problems()).toEqual([])
    }
    const row = Array.from({ length: 13 }, (_, at) => [
      `N${String(at + 1)}`,
      5 + (at % 5) * 10,
      8 + at * 3,
      at === 2 ? 60 : 1,
    ])
    let map: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (map = drawn({ items: row, named: [], peerLabels: row.map(([name]) => name) })))).toEqual([
      { field: "peerLabels", code: "block-count", note: expect.stringContaining("13 labelled items") },
    ])
    expect(map!.problems()).toEqual([])
  })
})
