import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const midnight = styles.find(({ id }) => id === "midnight")!.theme
const least = blocks().find(({ name }) => name === "logo-wall")!.minimum.w
const mark = "e".repeat(64)

type Layer = {
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly node: doom.Node
  readonly resolved: doom.Resolved
}

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("logo-wall", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Layer>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.set(doom.propOf(stored, "name") ?? "", { box: own, node: stored, resolved: node })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const logos = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    company: `Firm ${String(at + 1)}`,
    picture: mark,
    ratio: at % 2 === 0 ? "3.5" : "1",
  }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`logo-wall drew ${JSON.stringify(props)}`)
}

const fillOf = (layer: Layer | undefined) => JSON.stringify(layer?.resolved.fills)

describe("the logo wall", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems, also at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("logo-wall"), { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("logo-wall"), { theme, size: format.size, w: least }).problems).toEqual([])
      })

  it("gives a wide wordmark a little more area than a square mark in equal slots, at most six a row", () => {
    const { layers } = drawn({ logos: logos(13) })
    const wide = layers.get("Logo: Firm 1 logo mark")!.box
    const square = layers.get("Logo: Firm 2 logo mark")!.box
    expect(wide.w * wide.h).toBeGreaterThan(square.w * square.h * 1.2)
    expect(wide.w * wide.h).toBeLessThan(square.w * square.h * 1.6)
    expect(layers.get("Logo: Firm 1")!.box.w).toBe(layers.get("Logo: Firm 2")!.box.w)
    const rows = new Set(Array.from({ length: 13 }, (_, at) => layers.get(`Logo: Firm ${String(at + 1)}`)!.box.y))
    expect(rows.size).toBe(3)
  })

  it("sits every logo on the slide's own colour in a light style and on a light tile in a dark style", () => {
    const light = drawn({ logos: logos(4) }).layers
    expect(fillOf(light.get("Logo: Firm 1 logo"))).toContain(doom.resolveColor({ var: "background" }, neutral))
    const dark = drawn({ logos: logos(4) }, { theme: midnight }).layers
    expect(fillOf(dark.get("Logo: Firm 1 logo"))).toContain(doom.resolveColor({ var: "text" }, midnight))
    const named = drawn({ logos: [{ company: "Northwind" }, ...logos(3)] }, { theme: midnight }).layers
    expect(JSON.stringify(named.get("Logo: Northwind logo name")!.resolved.text)).toContain(
      doom.resolveColor({ var: "background" }, midnight),
    )
  })

  it("refuses a ratio that is not a width over a height, and a ratio without its picture", () => {
    expect(refusal({ logos: [...logos(3), { company: "Odd", picture: mark, ratio: "wide" }] })).toMatch(
      /ratio as its width/,
    )
    expect(refusal({ logos: [...logos(3), { company: "Odd", ratio: "2" }] })).toMatch(/a ratio but no picture/)
  })

  it("notes fewer than four logos and more than thirty, and draws them in smaller slots past twenty", () => {
    expect(noted("logo-wall", { logos: logos(30) })).toEqual(drawnWith())
    for (const count of [1, 3, 31, 40])
      expect(noted("logo-wall", { logos: logos(count) })).toEqual(
        drawnWith(["logos", "block-count", `${String(count)} logo`]),
      )
    const slot = (count: number) => drawn({ logos: logos(count) }).layers.get("Logo: Firm 1")!.box
    expect(slot(21).w).toBeLessThan(slot(20).w)
    expect(slot(21).h).toBeLessThan(slot(20).h)
  })
})
