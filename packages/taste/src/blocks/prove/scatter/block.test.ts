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
  const placed = block("scatter", props, { theme, size })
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

const centre = (box: Box) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })

describe("the scatter block", () => {
  it("places every item on one shared scale across and up", () => {
    const map = drawn({})
    const leeds = centre(map.at("Point: Leeds"))
    const glasgow = centre(map.at("Point: Glasgow"))
    const derby = centre(map.at("Point: Derby"))
    const across = (glasgow.x - leeds.x) / (6.3 - 1.4)
    const up = (leeds.y - glasgow.y) / (13.6 - 6.0)
    expect(derby.x - leeds.x).toBeCloseTo((2.6 - 1.4) * across, 1)
    expect(derby.y - leeds.y).toBeCloseTo((13.6 - 10.8) * -up, 1)
    expect(map.down("Point")).toHaveLength(18)
    expect(map.problems()).toEqual([])
  })

  it("names and colours only the items the message is about", () => {
    const map = drawn({})
    expect(map.text("Name: Bath")).toBe("Bath")
    expect(map.has("Name: Leeds")).toBe(false)
    const fill = (name: string) => doom.propOf(map.node(name), "fills")?.[0]
    expect(fill("Point: Leeds")).toEqual(fill("Point: Glasgow"))
    expect(fill("Point: Bath")).not.toEqual(fill("Point: Leeds"))
  })

  it("names both measures with their units and draws named average lines", () => {
    const map = drawn({})
    expect(map.text("Across title")).toBe("Store size, thousand m²")
    expect(map.text("Up title")).toBe("Sales per m², £ thousand")
    expect(map.text("Average across label")).toBe("Average")
    expect(map.text("Average up label")).toBe("Average")
    expect(drawn({ averages: "none" }).has("Average across")).toBe(false)
  })

  it("leaves an item missing a measure off the plot and says so in the note", () => {
    const items = [
      ["A", 1, 2],
      ["B", 2, 3],
      ["C", 3, 3],
      ["D", 4, 5],
      ["E", 5, 4],
      ["F", 6, 7],
      ["G", 7, 6],
      ["H", 8, 9],
      ["I", null, 4],
    ]
    expect(() => drawn({ items, named: [] })).toThrow(/note/)
    const map = drawn({ items, named: [], note: "1 store without data" })
    expect(map.has("Point: I")).toBe(false)
    expect(map.down("Point")).toHaveLength(8)
    expect(map.problems()).toEqual([])
  })

  it("keeps two hundred items, every one a point", () => {
    const items = Array.from({ length: 200 }, (_, i) => [`Store ${String(i + 1)}`, (i * 37) % 101, (i * 53) % 89])
    const map = drawn({ items, named: [] })
    expect(map.down("Point")).toHaveLength(200)
    expect(map.problems()).toEqual([])
  })

  it("notes fewer than eight items and draws them, and refuses fewer than two measured items and a named item that is not there", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    for (const count of [2, 4, 7]) {
      const items = Array.from({ length: count }, (_, i) => [`Store ${String(i + 1)}`, 3 + i, 4 + i * 2])
      let map: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (map = drawn({ items, named: [] })))).toEqual([
        {
          field: "items",
          code: "block-count",
          note: expect.stringMatching(/^\d items have both.*8 or more.*dot plot/),
        },
      ])
      expect(map!.down("Point")).toHaveLength(count)
      expect(map!.problems(), String(count)).toEqual([])
    }
    const half = [
      ["A", 1, 2],
      ["B", null, 3],
    ]
    expect(() => drawn({ items: half, named: [], note: "B has no data" })).toThrow(/two items or more that have both/)
    expect(() => drawn({ named: ["Paris"] })).toThrow(/not an item/)
  })

  it("notes more than twelve named items and names every one", () => {
    const items = Array.from({ length: 26 }, (_, i) => [
      `S${String(i + 1)}`,
      10 + (i % 6) * 15,
      10 + Math.floor(i / 6) * 20,
    ])
    for (const count of [13, 26]) {
      let map: ReturnType<typeof drawn> | undefined
      const named = items.slice(0, count).map(([name]) => name)
      expect(notesOf(() => (map = drawn({ items, named, averages: "none" })))).toEqual([
        { field: "named", code: "block-count", note: expect.stringContaining(`${String(count)} named items are more`) },
      ])
      expect(map!.down("Name")).toHaveLength(count)
      expect(map!.problems(), String(count)).toEqual([])
    }
  })

  it("sends a single item to the block that plots a few", () => {
    expect(() => drawn({ items: [["Market", 20, 700]], named: [] })).toThrow(
      "For fewer than 8 items, use bubble when a third measure sizes each item, or positioning-map when one item is your offering among competitors",
    )
  })
})
