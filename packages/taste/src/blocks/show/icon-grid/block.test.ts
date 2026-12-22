import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const least = blocks().find(({ name }) => name === "icon-grid")!.minimum.w

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("icon-grid", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Box>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      layers.set(doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? "", own)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const glyphs = "truck map-pin bell clock timer box file users star leaf ship anchor key lock tag flag sun".split(" ")
const features = (count: number, icons = true) =>
  Array.from({ length: count }, (_, at) => ({
    label: `Feature ${String(at + 1)}`,
    detail: "One short line about it.",
    icon: icons ? glyphs[at]! : "",
  }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`icon-grid drew ${JSON.stringify(props)}`)
}

describe("the icon grid", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems, also at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("icon-grid"), { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("icon-grid"), { theme, size: format.size, w: least }).problems).toEqual([])
      })

  it.each(styles)(
    "starts every label and every detail in a row at one height in $id, at its own width and its minimum",
    ({ theme }) => {
      for (const w of [undefined, least]) {
        const { layers } = drawn(sampleOf("icon-grid"), { theme, w })
        const tops = (part: string) =>
          new Set([...layers].filter(([name]) => name.endsWith(` ${part}`)).map(([, box]) => box.y))
        const rows = new Set([...layers].filter(([name]) => name.endsWith(" icon")).map(([, box]) => box.y)).size
        expect(tops("label").size).toBe(rows)
        expect(tops("detail").size).toBe(rows)
      }
    },
  )

  it("puts up to seven items in one row and eight to sixteen in two equal rows", () => {
    const row = drawn({ items: features(7) }).layers
    expect(new Set([1, 2, 7].map((n) => row.get(`Item: Feature ${String(n)} label`)!.y)).size).toBe(1)
    const two = drawn({ items: features(10) }).layers
    const tops = Array.from({ length: 10 }, (_, at) => two.get(`Item: Feature ${String(at + 1)} label`)!.y)
    expect(new Set(tops).size).toBe(2)
    expect(tops.filter((top) => top === tops[0]).length).toBe(5)
  })

  it("draws each icon above its label when every item has one, and leads with the bold label when none has", () => {
    const pictured = drawn({ items: features(4) }).layers
    const badge = pictured.get("Item: Feature 1 icon")!
    const glyph = pictured.get("Item: Feature 1 icon glyph")!
    expect(badge.y).toBeLessThan(pictured.get("Item: Feature 1 label")!.y)
    expect(glyph.w).toBeCloseTo(badge.w / 2)
    expect(glyph.x + glyph.w / 2).toBeCloseTo(badge.x + badge.w / 2)
    const plain = drawn({ items: features(4, false) }).layers
    expect([...plain.keys()].filter((name) => name.endsWith(" icon"))).toEqual([])
    expect(plain.get("Item: Feature 1 label")!.y).toBe(plain.get("Items")!.y)
  })

  it("refuses an item with no label and a name that is no icon", () => {
    expect(refusal({ items: [...features(2), { label: " " }] })).toMatch(/give item 3 a label/)
    expect(refusal({ items: features(3).map((each) => ({ ...each, icon: "A Truck" })) })).toMatch(/Lucide icon name/)
  })

  it("notes few or many items, a long label and icons that are missing, repeated or mixed, and draws them", () => {
    const plain = (count: number) => Array.from({ length: count }, (_, at) => ({ label: `Item ${String(at + 1)}` }))
    for (const count of [1, 2, 17, 24])
      expect(noted("icon-grid", { items: plain(count) })).toEqual(
        drawnWith(["items", "block-count", `${String(count)} item`]),
      )
    expect(noted("icon-grid", { items: [...plain(2), { label: "One label of far too many words" }] })).toEqual(
      drawnWith(["items.2.label", "block-words", "7 words"]),
    )
    const iconed = (...icons: readonly string[]) => ({
      items: icons.map((icon, at) => ({ label: `Item ${String(at + 1)}`, icon })),
    })
    expect(noted("icon-grid", iconed("truck", "star", ""))).toEqual(drawnWith(["items", "block-form", "some do not"]))
    expect(noted("icon-grid", iconed("truck", "star", "truck"))).toEqual(
      drawnWith(["items", "block-form", "share an icon"]),
    )
    expect(noted("icon-grid", iconed("truck", "star", "tabler/map"))).toEqual(
      drawnWith(["items", "block-form", "different icon families"]),
    )
  })
})
