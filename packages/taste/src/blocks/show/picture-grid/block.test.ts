import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../../tree/index.js"
import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const consulting = styles.find(({ id }) => id === "consulting")!.theme
const [wide] = formats

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

const machines = [
  { label: "Ship-to-shore crane" },
  { label: "Straddle carrier" },
  { label: "Reach stacker" },
  { label: "Yard tractor" },
  { label: "Rail crane" },
  { label: "Empty handler" },
  { label: "Terminal gate" },
]
const tiles = (count: number) => machines.slice(0, count)

function drawn(props: object, { theme = consulting, size = wide!.size } = {}) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("picture-grid", props, { theme, size })] }],
  })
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
  const named = (pattern: RegExp) => layers.filter(({ name }) => pattern.test(name))
  return {
    pictures: () => named(/^Tile: .+ picture$/),
    labels: () => named(/^Tile: .+ label$/),
    has: (name: string) => layers.some((layer) => layer.name === name),
    fills: (name: string) => doom.propOf(named(new RegExp(`^${name}$`))[0]!.node, "fills"),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const rowsOf = (layers: readonly Drawn[]) => [...new Set(layers.map(({ box }) => Math.round(box.y)))].length
const sizesOf = (layers: readonly Drawn[]) =>
  new Set(layers.map(({ box }) => `${box.w.toFixed(2)}x${box.h.toFixed(2)}`))
const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    if (error instanceof BlockPropertyError) return { field: error.field, note: error.message }
    throw error
  }
  return undefined
}

describe("the picture grid block", () => {
  it.each(styles.flatMap(({ id, theme }) => formats.map((format) => ({ id, theme, format }))))(
    "draws four equal tiles in one row with every label in one row below them in $id $format.name",
    ({ theme, format }) => {
      const grid = drawn({}, { theme, size: format.size })
      const pictures = grid.pictures()
      expect(pictures).toHaveLength(4)
      expect(sizesOf(pictures).size).toBe(1)
      expect(rowsOf(pictures)).toBe(1)
      expect(rowsOf(grid.labels())).toBe(1)
      const below = Math.max(...pictures.map(({ box }) => box.y + box.h))
      expect(grid.labels().every(({ box }) => box.y > below)).toBe(true)
      expect(pictures.map(({ box }) => box.x)).toEqual(pictures.map(({ box }) => box.x).toSorted((a, b) => a - b))
      expect(grid.problems()).toEqual([])
    },
  )

  it("keeps every picture the same size when one label runs to more lines than the others", () => {
    const grid = drawn({
      tiles: [{ label: "Ship-to-shore crane at the quay of the deep-water berth" }, ...tiles(4).slice(1)],
    })
    expect(sizesOf(grid.pictures()).size).toBe(1)
    expect(rowsOf(grid.labels())).toBe(1)
  })

  it("sets two tiles side by side, three or four in one row, five or six in three columns of two rows", () => {
    const shape = (count: number) => {
      const pictures = drawn({ tiles: tiles(count) }).pictures()
      expect(sizesOf(pictures).size, `${String(count)} tiles`).toBe(1)
      return { count: pictures.length, rows: rowsOf(pictures), columns: new Set(pictures.map(({ box }) => box.x)).size }
    }
    expect([2, 3, 4, 5, 6].map(shape)).toEqual([
      { count: 2, rows: 1, columns: 2 },
      { count: 3, rows: 1, columns: 3 },
      { count: 4, rows: 1, columns: 4 },
      { count: 5, rows: 2, columns: 3 },
      { count: 6, rows: 2, columns: 3 },
    ])
  })

  it("crops no picture wider than the slide's own 16:9, for two to six tiles in every style and format", () => {
    for (const { id, theme } of styles)
      for (const format of formats)
        for (const count of [2, 3, 4, 5, 6]) {
          const { box } = drawn({ tiles: tiles(count) }, { theme, size: format.size }).pictures()[0]!
          expect(box.w / box.h, `${String(count)} tiles in ${id} / ${format.name}`).toBeLessThanOrEqual(16 / 9)
        }
  })

  it("notes one picture and more than six, and draws them", () => {
    expect(noted("picture-grid", { tiles: tiles(1) })).toEqual(
      drawnWith(["tiles", "block-count", "picture-with-caption"]),
    )
    for (const count of [7, 12])
      expect(
        noted("picture-grid", {
          tiles: Array.from({ length: count }, (_, at) => ({ label: `Pier ${String(at + 1)}` })),
        }),
      ).toEqual(drawnWith(["tiles", "block-count", `${String(count)} pictures`]))
  })

  it("refuses a tile without a label, naming the tile, and a blank label", () => {
    expect(refusal({ tiles: [...tiles(3), { label: " " }] })).toEqual({
      field: "tiles",
      note: expect.stringContaining("one line of text that is not empty"),
    })
    expect(refusal({ tiles: [{ picture: "" }, ...tiles(2)] })).toEqual({
      field: "tiles",
      note: expect.stringContaining("tile 1"),
    })
  })

  it("keeps a tile with no picture at full size with the neutral fill and its label", () => {
    const asset = "a".repeat(64)
    const grid = drawn({ tiles: tiles(4).map((tile, at) => (at === 2 ? tile : { ...tile, picture: asset })) })
    expect(sizesOf(grid.pictures()).size).toBe(1)
    expect(grid.fills("Tile: Reach stacker picture")).toEqual([{ kind: "solid", color: { var: "background2" } }])
    expect(grid.fills("Tile: Ship-to-shore crane picture")).toMatchObject([{ kind: "image", asset }])
    expect(grid.labels()).toHaveLength(4)
  })

  it("draws a title above the tiles, and none when the title is empty", () => {
    expect(drawn({}).has("Title")).toBe(true)
    expect(drawn({ title: "" }).has("Title")).toBe(false)
  })
})
