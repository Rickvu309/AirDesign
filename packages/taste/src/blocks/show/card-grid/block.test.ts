import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const least = blocks().find(({ name }) => name === "card-grid")!.minimum.w

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("card-grid", props, { theme, size, room: w === undefined ? {} : { w } })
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

const examples = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ title: `Example ${String(at + 1)}`, line: "One short line about it." }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`card-grid drew ${JSON.stringify(props)}`)
}

describe("the card grid", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems, also at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("card-grid"), { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("card-grid"), { theme, size: format.size, w: least }).problems).toEqual([])
      })

  it.each(styles)(
    "draws every card and its picture at one size, the title and line under the picture, in $id",
    ({ theme }) => {
      const { layers } = drawn(sampleOf("card-grid"), { theme })
      const names = ["Concrete armour", "Salt marsh", "Dunes", "Timber groynes"]
      const sizes = (part: string) =>
        new Set(
          names.map((name) =>
            JSON.stringify([layers.get(`Card: ${name}${part}`)!.w, layers.get(`Card: ${name}${part}`)!.h]),
          ),
        )
      expect(sizes("").size).toBe(1)
      expect(sizes(" picture").size).toBe(1)
      const picture = layers.get("Card: Timber groynes picture")!
      expect(picture.y + picture.h).toBeLessThanOrEqual(layers.get("Card: Timber groynes title")!.y)
      expect(layers.get("Card: Timber groynes title")!.y).toBeLessThan(layers.get("Card: Timber groynes line")!.y)
    },
  )

  it("puts up to four cards in one row and five or six in three columns of two rows", () => {
    const four = drawn({ cards: examples(4) }).layers
    expect(new Set([1, 4].map((n) => four.get(`Card: Example ${String(n)}`)!.y)).size).toBe(1)
    const five = drawn({ cards: examples(5) }).layers
    expect(five.get("Card: Example 4")!.x).toBe(five.get("Card: Example 1")!.x)
    expect(five.get("Card: Example 4")!.y).toBeGreaterThan(five.get("Card: Example 1")!.y)
  })

  it("refuses a card with no title", () => {
    expect(refusal({ cards: [...examples(2), { line: "No title here." }] })).toMatch(/give card 3 a title/)
  })

  it("notes one card, more than six and a card with no line, and draws them", () => {
    expect(noted("card-grid", { cards: examples(1) })).toEqual(drawnWith(["cards", "block-count", "one card"]))
    const eight = examples(8).map((each) => ({ ...each, line: "One short line." }))
    expect(noted("card-grid", { cards: eight })).toEqual(drawnWith(["cards", "block-count", "8 cards"]))
    expect(noted("card-grid", { cards: [...examples(2), { title: "Alone" }] })).toEqual(
      drawnWith(["cards.2.line", "block-form", "card 3 has no line"]),
    )
    const { layers } = drawn({ cards: eight })
    const rows = new Set(eight.map(({ title }) => layers.get(`Card: ${title}`)!.y))
    expect(rows.size).toBe(2)
    expect(refusal({ cards: examples(12) })).toMatch(/needs \d+ px of height/)
  })
})
