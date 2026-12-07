import { describe, expect, it } from "vitest"

import { block, blockOf, formats, styles } from "./index.js"
import { drawnBlock as drawn } from "./testing/drawn-block.js"

const name = "market-sizing"
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
const looks = formats.flatMap(({ name: format, size }) =>
  styles.map(({ id, theme }) => [`${format}/${id}`, theme, size] as const),
)
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
type Tier = { readonly name: string; readonly value: number; readonly basis: string }
const tiers = defaults.tiers as readonly Tier[]
const keys = tiers.map(({ name: tier }) => tier)

const refusal = (props: object) => {
  try {
    block(name, props, deck)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`market-sizing drew ${JSON.stringify(props)}`)
}

describe("market-sizing", () => {
  it.each(looks)("draws with no layout problem on %s", (_, theme, size) => {
    expect(drawn(name, {}, theme, size).problems).toEqual([])
  })

  it("nests each tier in the one before it from one shared corner, with areas in proportion", () => {
    const { named } = drawn(name, {}, deck.theme, deck.size)
    const boxes = keys.map((key) => named(`Tier box: ${key}`))
    const [total, serviceable, obtainable] = boxes
    for (const inner of [serviceable!, obtainable!]) {
      expect(inner.x).toBeCloseTo(total!.x, 0)
      expect(inner.y + inner.h).toBeCloseTo(total!.y + total!.h, 0)
    }
    boxes.forEach((box, at) =>
      expect((box.w * box.h) / (total!.w * total!.h)).toBeCloseTo(tiers[at]!.value / tiers[0]!.value, 2),
    )
  })

  it("puts each tier's figure in one column, level with the top of its box", () => {
    const { named } = drawn(name, {}, deck.theme, deck.size)
    const entries = keys.map((key) => named(`Tier: ${key}`))
    const boxes = keys.map((key) => named(`Tier box: ${key}`))
    entries.forEach((entry, at) => {
      expect(entry.x).toBeCloseTo(entries[0]!.x, 0)
      expect(entry.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.w)
      expect(entry.y).toBeCloseTo(boxes[at]!.y, 0)
    })
  })

  it("refuses tiers that do not nest, a missing basis and other counts", () => {
    expect(refusal({ tiers: tiers.slice(0, 1) })).toMatch(/two or three tiers.*share-box.*funnel/)
    expect(refusal({ tiers: [...tiers, { ...tiers[2]!, name: "Year one" }] })).toMatch(/two or three tiers/)
    expect(refusal({ tiers: [tiers[0], tiers[2], tiers[1]] })).toMatch(/must be smaller than/)
    expect(refusal({ tiers: tiers.map((tier, at) => (at === 1 ? { ...tier, basis: " " } : tier)) })).toMatch(
      /basis of its figure/,
    )
    expect(refusal({ tiers: [tiers[0], tiers[1], { ...tiers[2]!, value: 0.01 }] })).toMatch(/too small/)
  })
})
