import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { referenceStackPoster } from "./testing/poster-sample.js"
import { variablesOf } from "../../../variables/index.js"

const name = "reference-stack"
const wide = formats.find(({ name }) => name === "wide")!
const deck = { theme: styles[0]!.theme, size: wide.size }
const defaults = Object.fromEntries(
  Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]),
)
const bands = defaults.bands as readonly { readonly name: string; readonly chips: readonly string[] }[]
const rails = defaults.rails as readonly { readonly name: string }[]
const smallest = {
  bands: [
    { name: "Application Infrastructure", chips: ["Identity and access"] },
    { name: "Shared Infrastructure", chips: ["Object storage"] },
  ],
  rails: [{ name: "Traffic Management" }, { name: "Security and privacy" }],
}
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, theme, size] as const),
)

describe(name, () => {
  it.each(looks)(
    "draws the default, the smallest stack and both at their minimum without a problem on %s",
    (_, theme, size) => {
      for (const props of [{}, smallest]) {
        const { minW } = (block(name, props, { theme, size }).props as { sizing: { minW: number } }).sizing
        for (const room of [{}, { w: minW }]) expect(drawn(name, props, theme, size, room).problems).toEqual([])
      }
    },
  )

  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws a full slide of five bands, fifteen chips and three rails on a wide slide in %s",
    (_, theme) => {
      const full = {
        bands: bands.map((band, at) => ({
          ...band,
          chips: [
            ...band.chips,
            { name: ["Reports", "Features", "Queues", "Backups", "Storage"][at]!, icon: "aws/s3" },
          ],
        })),
      }
      const { minW } = (block(name, full, { theme, size: wide.size }).props as { sizing: { minW: number } }).sizing
      for (const room of [{}, { w: minW }]) expect(drawn(name, full, theme, wide.size, room).problems).toEqual([])
    },
  )

  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws the poster without a problem in %s",
    (_, theme) => {
      expect(drawn(name, referenceStackPoster, theme, wide.size).problems).toEqual([])
      const four = {
        ...referenceStackPoster,
        bands: (referenceStackPoster.bands as readonly { readonly chips: readonly unknown[] }[]).map((band) => ({
          ...band,
          chips: band.chips.slice(0, 2),
        })),
        rails: [...(referenceStackPoster.rails as readonly object[]), { name: "Compliance", icon: "aws/config" }],
      }
      expect(drawn(name, four, theme, wide.size).problems).toEqual([])
    },
  )

  it("draws the rails as outlines with no key under the stack", () => {
    const tree = block(name, {}, deck)
    const { doom: drawn } = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
    const nodes = [...drawn.nodes.values()]
    expect(nodes.filter((node) => doom.propOf(node, "name")?.startsWith("Key") === true)).toEqual([])
    const rail = nodes.find((node) => doom.propOf(node, "name") === "Rail: Security")!
    expect(JSON.stringify(doom.propOf(rail, "fills"))).not.toContain("accent1")
    expect(JSON.stringify(doom.propOf(rail, "strokes"))).toContain("accent1")
  })

  it("draws every rail beside the bands from the top band to the bottom one", () => {
    const { named } = drawn(name, {}, deck.theme, deck.size)
    const top = named(`Band: ${bands[0]!.name}`)
    const bottom = named(`Band: ${bands.at(-1)!.name}`)
    const xs = rails.map(({ name }) => {
      const rail = named(`Rail: ${name}`)
      expect(rail.y).toBeCloseTo(top.y)
      expect(rail.y + rail.h).toBeCloseTo(bottom.y + bottom.h)
      expect(rail.x).toBeGreaterThan(top.x + top.w)
      return rail.x
    })
    expect(xs).toEqual([...xs].sort((one, other) => one - other))
  })

  it("keeps the declared minimum equal to the drawn width", () => {
    const variables = variablesOf(deck.theme, deck.size)
    const tree = block(name, smallest, { ...deck, room: {} })
    const { minW } = (tree.props as { sizing: { minW: number } }).sizing
    expect(minW).toBeLessThan(Number(variables["layout.region.body.w"]))
    expect(drawn(name, smallest, deck.theme, deck.size, { w: minW }).named("Reference stack").w).toBe(minW)
  })

  it("refuses fewer than two rails and a rail over some bands, naming layers", () => {
    expect(() => block(name, { rails: [{ name: "Security" }] }, deck)).toThrow(
      /use layers for bands, chips or a single bracket/,
    )
    expect(() => block(name, { rails: [] }, deck)).toThrow(/use layers/)
    expect(() =>
      block(name, { rails: [{ name: "Security" }, { name: "Billing", from: "Analytics", to: "Storage" }] }, deck),
    ).toThrow(/covers only some bands.*use layers/)
    expect(() => block(name, { groups: [] }, deck)).toThrow(/bracket: use layers/)
  })

  it("asks for chips, distinct names and at least two bands", () => {
    expect(() => block(name, { bands: [bands[0]] }, deck)).toThrow(/at least 2 bands/)
    expect(() => block(name, { bands: [bands[0], { name: "Storage", chips: [] }] }, deck)).toThrow(
      /at least one capability chip/,
    )
    expect(() => block(name, { bands: [bands[0], bands[0]] }, deck)).toThrow(/two bands are named/)
  })

  it("moves a stack larger than a slide to the poster, and splits one larger than the poster", () => {
    const tall = { bands: [...bands, { name: "Edge", chips: ["Content delivery"] }] }
    expect((block(name, tall, deck).props as { name?: string }).name ?? block(name, tall, deck).name).toBe(
      "Reference stack poster",
    )
    expect(() => block(name, { ...tall, size: "slide" }, deck)).toThrow(/use size auto or poster/)
    const many = {
      size: "poster",
      bands: Array.from({ length: 9 }, (_, at) => ({ name: `Level ${String(at)}`, chips: [`Part ${String(at)}`] })),
    }
    expect(() => block(name, many, deck)).toThrow(/split it/)
    const four = { ...referenceStackPoster, rails: [...rails, { name: "Cost control" }] }
    expect(() => block(name, four, deck)).toThrow(/holds 3 chips and a band holds 2 beside 4 rails/)
  })
})
