import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blockOf, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { referenceStackPoster } from "./testing/poster-sample.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

  const nodesOf = (props: object) => {
    const tree = block(name, props, deck)
    return [...doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] }).doom.nodes.values()]
  }
  const named = (nodes: readonly doom.Node[], prefix: string) =>
    nodes.filter((node) => doom.propOf(node, "name")?.startsWith(prefix) === true)

  it("draws each concern as a lit rail with a mark at every level and no key", () => {
    const nodes = nodesOf({})
    expect(named(nodes, "Key")).toEqual([])
    for (const { name: rail } of rails) {
      const marks = named(nodes, `Rail mark: ${rail} at `)
      expect(marks).toHaveLength(bands.length)
      for (const mark of marks) expect(JSON.stringify(doom.propOf(mark, "fills"))).toContain("accent1")
    }
  })

  it("lights only the rails named in focus and none for an empty list", () => {
    const lit = (props: object) =>
      named(nodesOf(props), "Rail mark: ")
        .filter((node) => JSON.stringify(doom.propOf(node, "fills")).includes("accent1"))
        .map((node) => doom.propOf(node, "name")!.split(" at ")[0])
    expect(new Set(lit({ focus: ["Security"] }))).toEqual(new Set(["Rail mark: Security"]))
    expect(lit({ focus: [] })).toEqual([])
    expect(() => nodesOf({ focus: ["Billing"] })).toThrow(/no rail is named Billing/)
  })

  it("refuses no rails and a rail over some bands, naming layers", () => {
    expect(() => block(name, { rails: [] }, deck)).toThrow(/use layers/)
    expect(() =>
      block(name, { rails: [{ name: "Security" }, { name: "Billing", from: "Analytics", to: "Storage" }] }, deck),
    ).toThrow(/covers only some bands.*use layers/)
    expect(() => block(name, { groups: [] }, deck)).toThrow(/bracket: use layers/)
  })

  it("asks for chips and distinct names", () => {
    expect(() => block(name, { bands: [bands[0], { name: "Storage", chips: [] }] }, deck)).toThrow(
      /at least one capability chip/,
    )
    expect(() => block(name, { bands: [bands[0], bands[0]] }, deck)).toThrow(/two bands are named/)
  })

  it("moves a stack larger than a slide to the poster, and notes what reads worse", () => {
    const tall = { bands: [...bands, { name: "Edge", chips: ["Content delivery"] }] }
    expect((block(name, tall, deck).props as { name?: string }).name ?? block(name, tall, deck).name).toBe(
      "Reference stack poster",
    )
    const many = {
      size: "poster",
      bands: Array.from({ length: 9 }, (_, at) => ({ name: `Level ${String(at)}`, chips: [`Part ${String(at)}`] })),
    }
    const four = { ...referenceStackPoster, rails: [...rails, { name: "Cost control" }] }
    expect(notedDraw(name, {}).notes).toEqual([])
    for (const [props, field, said] of [
      [{ ...tall, size: "slide" }, "bands", "Use size auto or poster"],
      [many, "bands", "9 bands are more than the 8 a poster"],
      [four, "bands", "more than the 2 a band beside 4 rails"],
      [{ bands: [bands[0]] }, "bands", "one band"],
      [{ rails: [{ name: "Security" }] }, "rails", "one rail"],
    ] as const) {
      const drawn = notedDraw(name, props)
      expect(drawn).toMatchObject({ refused: undefined, problems: [] })
      expect(drawn.notes[0]).toMatchObject({ field, code: "block-count", note: expect.stringContaining(said) })
    }
  })
})
