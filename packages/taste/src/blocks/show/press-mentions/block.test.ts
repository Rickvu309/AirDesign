import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const least = blocks().find(({ name }) => name === "press-mentions")!.minimum.w

type Layer = {
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly node: doom.Node
}

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("press-mentions", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Layer>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.set(doom.propOf(stored, "name") ?? "", { box: own, node: stored })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const mentions = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    publication: `Paper ${String(at + 1)}`,
    line: "A short headline about it",
  }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`press-mentions drew ${JSON.stringify(props)}`)
}

const chars = (layer: Layer | undefined) => doom.propOf(layer?.node, "text")?.chars

describe("the press mentions", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn({}, { theme, size: format.size, w: least }).problems).toEqual([])
      })

  it("sets each masthead before its line, the line in quotation marks, the same way for every mention", () => {
    const { layers } = drawn({})
    const masthead = layers.get("Mention: NPR masthead")!
    const line = layers.get("Mention: NPR line")!
    expect(masthead.box.x + masthead.box.w).toBeLessThan(line.box.x)
    expect(chars(layers.get("Mention: NPR masthead logo name"))).toBe("NPR")
    expect(chars(line)).toMatch(/^“Artemis II astronauts heading home after historic moon.flyby”$/)
    expect(layers.get("Mention: Al Jazeera line")!.box.x).toBe(line.box.x)
  })

  it("stacks four mentions in one column and five to eight in two", () => {
    const one = drawn({ mentions: mentions(4) }).layers
    expect(new Set([1, 4].map((n) => one.get(`Mention: Paper ${String(n)}`)!.box.x)).size).toBe(1)
    const two = drawn({ mentions: mentions(6) }).layers
    expect(two.get("Mention: Paper 2")!.box.x).toBeGreaterThan(two.get("Mention: Paper 1")!.box.x)
  })

  it("notes few or many mentions and a long line, and draws them", () => {
    for (const count of [1, 2, 9, 10])
      expect(noted("press-mentions", { mentions: mentions(count) })).toEqual(
        drawnWith(["mentions", "block-count", `${String(count)} mention`]),
      )
    expect(
      noted("press-mentions", { mentions: [...mentions(2), { publication: "Long", line: "word ".repeat(24) }] }),
    ).toEqual(drawnWith(["mentions.2.line", "block-words", "24 words"]))
    expect(refusal({ mentions: mentions(17) })).toMatch(/needs \d+ px of height/)
  })

  it("refuses a masthead ratio that is not a width over a height", () => {
    expect(refusal({ mentions: [...mentions(3), { publication: "Odd", line: "A line.", ratio: "wide" }] })).toMatch(
      /ratio as its width/,
    )
  })
})
