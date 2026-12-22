import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, blockOf, formats, lineProblems, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const name = "data-partitioning"
const { theme } = styles[0]!
const { size } = formats[0]!
const defaults = () =>
  Object.fromEntries(Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]))

describe("data partitioning", () => {
  it.each(["key", "strategy", "ranges", "links"])("refuses a custom diagram missing %s", (field) => {
    const props = defaults()
    delete props[field]
    expect(() => block(name, props, { theme, size })).toThrow(/cell-architecture.*treemap/)
  })

  const mapped = (strategy: string, owners: readonly string[]) => ({
    ...defaults(),
    strategy,
    bounds: strategy === "range" ? "Lower bound inclusive, upper bound exclusive" : "",
    hot: [],
    ranges: owners.map((shard, at) => ({ label: `Band ${String(at + 1)}`, shard })),
  })

  it("reorders hash shards to draw ordered, crossing-free fan-in", () => {
    const tree = block(name, mapped("hash", ["Shard 3", "Shard 3", "Shard 1", "Shard 2", "Shard 2"]), { theme, size })
    const deck = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
    const layers = doom.resolveSlide(deck.doom, deck.slides[0]!, doom.measureWith({}))
    const diagram = layers[0]!.children[1]!
    const names = [...diagram.children[2]!.children, ...diagram.children]
      .map(({ id }) => [...deck.doom.nodes.values()].find((node) => node.id === id))
      .map((node) => doom.propOf(node, "name"))
    expect(names.filter((each) => /^Shard \d$/u.test(each ?? ""))).toEqual(["Shard 3", "Shard 1", "Shard 2"])
    expect(names.filter((each) => each?.startsWith("Assign "))).toHaveLength(5)
    expect(lineProblems(deck.doom, layers, "all")).toEqual([])
  })

  it("draws the bound convention above the range cells", () => {
    const props = mapped("range", ["Shard 1", "Shard 2", "Shard 3"])
    expect(() => block(name, { ...props, title: "", scope: "" }, { theme, size })).not.toThrow()
  })

  it("refuses interleaved bucket assignments and nonmonotone range owners", () => {
    expect(() => block(name, mapped("hash", ["Shard 1", "Shard 2", "Shard 1", "Shard 3"]), { theme, size })).toThrow(
      /interleaved/,
    )
    expect(() => block(name, mapped("range", ["Shard 2", "Shard 1", "Shard 3"]), { theme, size })).toThrow(
      /shard order/,
    )
  })

  it("lights only the hot bucket's assignment and draws no dashed frame", () => {
    const tree = block(name, {}, { theme, size })
    const { doom: drawn } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
    const nodes = [...drawn.nodes.values()]
    expect(nodes.filter((node) => doom.propOf(node, "stroke")?.dash === "dash")).toEqual([])
    const lit = nodes.filter(
      (node) =>
        doom.propOf(node, "name")?.startsWith("Assign ") === true &&
        JSON.stringify(doom.propOf(node, "strokes")).includes("accent1"),
    )
    expect(lit.map((node) => doom.propOf(node, "name"))).toEqual(["Assign Bucket 020–039"])
    expect(nodes.some((node) => doom.propOf(node, "name") === "Mapping and replica key")).toBe(false)
  })
})

it("notes more ranges and role rows than read well, and refuses shards wider than the slide", () => {
  const roles = ["Leader", "Follower", "Learner", "Witness"]
  const some = (count: number) => Array.from({ length: count }, (_, at) => String(at + 1))
  const split = (shards: number, ranges: number, copies: number) => {
    const words = { technology: "", does: "" }
    const copy = (shard: string, at: string) => `Copy ${shard}${at}`
    return {
      key: "customerId",
      strategy: "hash",
      zones: [{ name: "Zone A", icon: "" }],
      ranges: some(ranges).map((at) => ({
        label: `Bucket ${at}`,
        shard: `Shard ${String(Math.ceil((Number(at) * shards) / ranges))}`,
      })),
      parts: some(shards).flatMap((shard) => [
        { name: `Shard ${shard}`, layer: "", type: "shard", ...words },
        ...some(copies).map((at) => ({
          name: copy(shard, at),
          layer: "Zone A",
          type: "replica",
          role: roles[Number(at) - 1]!,
          ...words,
        })),
      ]),
      links: some(shards).flatMap((shard) =>
        some(copies).map((at) => ({ from: `Shard ${shard}`, to: copy(shard, at), over: "Replica group" })),
      ),
    }
  }
  expect(notedDraw(name, {}).notes).toEqual([])
  for (const [props, field, said] of [
    [split(3, 8, 2), "ranges", "8 ranges are more than the 5"],
    [split(3, 3, 4), "parts", "4 role rows"],
  ] as const) {
    const drawn = notedDraw(name, props)
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([{ field, code: "block-count", note: expect.stringContaining(said) }])
  }
  const wide = notedDraw(name, split(6, 6, 2))
  expect(wide.notes.map(({ field }) => field)).toEqual(["ranges", "parts"])
  expect(wide.refused).toMatch(/6 shards need \d+ px/)
})
