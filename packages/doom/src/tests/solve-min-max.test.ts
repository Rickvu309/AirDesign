import { describe, expect, it } from "vitest"
import { type Layout, type Theme, bakeLayout, props, solveLayout } from "../index.js"
import type { Sizing } from "../model/layout.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import {
  advance,
  block,
  column,
  label,
  lineHeight,
  measure,
  padding,
  plainTheme,
  row,
  spot,
} from "../testing/doom-fixtures-art.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function solved(children: readonly TreeNode[], theme: Theme = plainTheme) {
  const grown = doomFromTree({ theme, slides: [{ children }] })
  const boxes = solveLayout(grown.doom, grown.slides[0]!, measure)
  const at = (name: string): Box => {
    const box = boxes.get(grown.ids[name]!)
    if (box === undefined) throw new Error(`no box for ${name}`)
    return box
  }
  return { at, ...grown }
}

const frame = (name: string, layout: Layout, children: readonly TreeNode[], props: object = {}): TreeNode => ({
  type: "frame",
  name,
  props: { box: spot(0, 0, 600, 200), layout, ...props },
  children,
})
const sized = (sizing: Sizing) => ({ sizing })
const hugging = (chars: string, sizing: Partial<Sizing> = {}) =>
  label("t", chars, { sizing: { w: "hug", h: "hug", ...sizing } }, { resize: "widthAndHeight" })

describe("a layer's min and max size", () => {
  it("wraps hugging words at the max width and grows the height to fit", () => {
    const words = "aaaa bbbb cccc dddd"
    expect(solved([hugging(words)]).at("t")).toMatchObject({ w: words.length * advance, h: lineHeight })
    expect(solved([hugging(words, { maxW: 120 })]).at("t")).toMatchObject({ w: 120, h: 2 * lineHeight })
  })

  it("keeps a hugging frame at least as big as its min and lays its children out in that size", () => {
    const { at } = solved([
      frame("card", column({}, 0, padding(0), "center-center"), [block("dot", 20, 20)], {
        sizing: { w: "hug", h: "hug", minW: 100, minH: 72 },
      }),
    ])
    expect(at("card")).toMatchObject({ w: 100, h: 72 })
    expect(at("dot")).toMatchObject({ x: 40, y: 26 })
  })

  it("holds a fixed box inside its min and max", () => {
    const fixed = (minW: number, maxH: number) =>
      solved([block("box", 50, 300, sized({ w: "fixed", h: "fixed", minW, maxH }))]).at("box")
    expect(fixed(80, 120)).toMatchObject({ w: 80, h: 120 })
    expect(fixed(10, 400)).toMatchObject({ w: 50, h: 300 })
  })

  it("stops a filling child at its max and shares the rest among the other filling children", () => {
    const { at } = solved([
      frame("row", row({}, 10), [
        block("narrow", 0, 10, sized({ w: "fill", h: "fixed", maxW: 100 })),
        block("wide", 0, 10, sized({ w: "fill", h: "fixed" })),
        block("least", 0, 10, sized({ w: "fill", h: "fixed", minW: 300 })),
      ]),
    ])
    expect(at("narrow")).toMatchObject({ x: 0, w: 100 })
    expect(at("wide")).toMatchObject({ x: 110, w: 180 })
    expect(at("least")).toMatchObject({ x: 300, w: 300 })
  })

  it("aligns a child that fills the cross axis up to its max by the frame's alignment", () => {
    const { at } = solved([
      frame("row", row({}, 0, padding(0), "center-left"), [
        block("bar", 40, 0, sized({ w: "fixed", h: "fill", maxH: 120 })),
      ]),
    ])
    expect(at("bar")).toMatchObject({ y: 40, h: 120 })
  })

  it("keeps a grid cell's filling child inside its max", () => {
    const { at } = solved([
      frame("grid", { mode: "grid", columns: [{ fr: 1 }], rows: [{ fr: 1 }], gap: 0, padding: padding(0) }, [
        block("cell", 1, 1, { cell: { row: 0, col: 0 }, sizing: { w: "fill", h: "fill", maxW: 360, maxH: 80 } }),
      ]),
    ])
    expect(at("cell")).toMatchObject({ x: 0, y: 0, w: 360, h: 80 })
  })

  it("gives graph nodes their min height when their words are shorter", () => {
    const node = (name: string, rank: number) =>
      label(
        name,
        "API",
        { graph: { rank }, sizing: { w: "fill", h: "hug", minH: 72, maxW: 360 } },
        { resize: "height", padding: padding(16) },
      )
    const { at } = solved([
      frame(
        "graph",
        { mode: "graph", direction: "down", arrange: "ranks", rankGap: 48, gap: 8, padding: padding(0) },
        [node("top", 0), node("bottom", 1)],
        { box: spot(0, 0, 1000, 400), sizing: { w: "fixed", h: "hug" } },
      ),
    ])
    expect(at("top")).toMatchObject({ y: 0, h: 72 })
    expect(at("top").w).toBeLessThanOrEqual(360)
    expect(at("bottom").y).toBe(72 + 48)
  })

  it("narrows a plot mark to its max and keeps it centred on its slot", () => {
    const { at } = solved([
      frame(
        "chart",
        {
          mode: "plot",
          x: { kind: "band", count: 2, share: 1 },
          y: { kind: "linear", min: 0, max: 10 },
          padding: padding(0),
        },
        [block("bar", 1, 1, { plot: { x: 0, y: [0, 10] }, sizing: { w: "fill", h: "fixed", maxW: 100 } })],
        { box: spot(0, 0, 600, 200) },
      ),
    ])
    expect(at("bar")).toMatchObject({ x: 100, w: 100, y: 0, h: 200 })
  })

  it("refuses a min above its max and takes min and max on either axis", () => {
    expect(props.sizing.read({ w: "hug", h: "hug", minW: 10, maxW: 300, minH: 72, maxH: 72 })).toEqual({
      w: "hug",
      h: "hug",
      minW: 10,
      maxW: 300,
      minH: 72,
      maxH: 72,
    })
    expect(props.sizing.read({ w: "hug", h: "hug", minH: 80, maxH: 72 })).toHaveProperty("refused")
    expect(props.sizing.read({ w: "hug", h: "hug", minW: -1 })).toHaveProperty("refused")
  })

  it("keeps min and max when auto layout is removed and the children turn fixed", () => {
    const { doom, ids } = solved([
      frame("row", row({}, 10), [block("one", 0, 10, sized({ w: "fill", h: "fixed", maxW: 100 }))]),
    ])
    const writes = bakeLayout(doom, ids.row!, measure)
    expect(writes).toContainEqual({ node: ids.one, prop: "sizing", value: { w: "fixed", h: "fixed", maxW: 100 } })
  })
})
