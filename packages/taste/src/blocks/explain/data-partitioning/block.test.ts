import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, blockOf, formats, lineProblems, styles } from "../../../index.js"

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
