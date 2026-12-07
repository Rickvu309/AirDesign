import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { refusal } from "./testing/refusal.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

function drawn(props: object = {}) {
  const tree = block("breakeven", props, deck)
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
  const walk = (nodes: readonly doom.Resolved[]): doom.Resolved[] =>
    nodes.flatMap((node) => [node, ...walk(node.children)])
  const layers = walk(doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({})))
  return new Map(layers.map((node) => [doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name"), node]))
}

const words = (layer: doom.Resolved | undefined) =>
  layer?.text?.lines.map(({ runs }) => runs.map(({ text }) => text).join("")).join("\n")
const centre = (layer: doom.Resolved | undefined) => (layer === undefined ? NaN : layer.box.x + layer.box.w / 2)

describe("the breakeven block", () => {
  it("works out the break-even volume and revenue and marks them where revenue crosses total cost", () => {
    const layers = drawn()
    expect(words(layers.get("Break-even label"))).toBe("Break-even 70k cases\n£6.7m revenue")
    expect(words(layers.get("Note"))).toMatch(/^Margin of safety 25k cases, 26% of plan/)
    expect(words(layers.get("Plan label"))).toBe("Plan 95k cases: £1.5m profit")
    expect(centre(layers.get("Break-even"))).toBeCloseTo(centre(layers.get("Break-even drop")), 0)
  })

  it("shades loss before the break-even volume and profit after it, and drops the plan when none is given", () => {
    const layers = drawn({ plan: null })
    const even = centre(layers.get("Break-even"))
    expect(centre(layers.get("Loss label"))).toBeLessThan(even)
    expect(centre(layers.get("Profit label"))).toBeGreaterThan(even)
    expect(layers.has("Plan")).toBe(false)
    expect(words(layers.get("Note"))).toMatch(/^Price and unit cost held flat/)
  })

  it("refuses a price that never covers unit cost and a capacity short of break-even", () => {
    expect(refusal("breakeven", { unitPrice: 0.03 }).message).toMatch(/above unitCost/)
    expect(refusal("breakeven", { capacity: 60 }).message).toMatch(/beyond the break-even volume of 70/)
  })
})
