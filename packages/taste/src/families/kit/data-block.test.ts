import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../block-props.js"
import { kitFor } from "../../parts/index.js"
import { deck, laidBlock } from "../../testing/laid-block.js"
import { block } from "../../catalog/index.js"
import { dataBlock } from "./data-block.js"

const kickerCases = [
  {
    name: "statement",
    without: {
      names: ["Statement", "Statement", "Support"],
      boxes: { Statement: [0, 269.28], Support: [297.28, 50.4] },
    },
    spaces: {
      names: ["Statement", "Kicker", "Statement", "Support"],
      boxes: { Kicker: [0, 28.8], Statement: [56.8, 269.28], Support: [354.08, 50.4] },
    },
  },
  {
    name: "hero-picture",
    without: { names: ["Hero", "Band", "Headline"], boxes: { Band: [708.48, 275.52], Headline: [48, 179.52] } },
    spaces: {
      names: ["Hero", "Band", "Kicker", "Headline"],
      boxes: { Band: [663.68, 320.32], Kicker: [48, 28.8], Headline: [92.8, 179.52] },
    },
  },
] as const

describe("a kicker drawn from data, as the code on main drew it", () => {
  it.each(kickerCases)("$name draws no kicker for exactly an empty one", ({ name, without }) => {
    const laid = laidBlock(name, { kicker: "" })
    expect(laid.names).toEqual(without.names)
    for (const [layer, [y, h]] of Object.entries(without.boxes)) {
      expect(laid.boxes.get(layer)?.y).toBeCloseTo(y, 6)
      expect(laid.boxes.get(layer)?.h).toBeCloseTo(h, 6)
    }
  })

  it.each(kickerCases)("$name draws a kicker of two spaces as a line of its own", ({ name, spaces }) => {
    const laid = laidBlock(name, { kicker: "  " })
    expect(laid.names).toEqual(spaces.names)
    for (const [layer, [y, h]] of Object.entries(spaces.boxes)) {
      expect(laid.boxes.get(layer)?.y).toBeCloseTo(y, 6)
      expect(laid.boxes.get(layer)?.h).toBeCloseTo(h, 6)
    }
  })
})

const spanned = dataBlock({
  definition: "spanned",
  kind: "block",
  v: 1,
  block: {
    evidence: ["One opening claim or question"],
    purpose: "Show a title.",
    layout: "sequence",
    minimum: { w: "{sizing.statement.minimum.w}" },
  },
  props: { title: { type: "text", default: "Why now" } },
  root: {
    type: "frame",
    name: "Spanned",
    props: {
      box: { x: 0, y: 0, w: "{layout.region.statement.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: "{space.350}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      {
        type: "shape",
        name: "Title",
        props: {
          geometry: { kind: "rect" },
          sizing: { w: "fill", h: "hug" },
          text: {
            chars: { $slot: "title" },
            spans: [{ end: { $length: { $slot: "title" } }, bold: true }],
            paras: [{ align: "center" }],
            style: "caption",
            resize: "height",
            alignV: "top",
          },
        },
      },
    ],
  },
})

const built = (title: string) => spanned.build({ title }, kitFor(spanned))

describe("a tree drawn from data goes through Doom's readers before it is used", () => {
  it("passes a title Doom reads on to taste's rule that a block draws text through a part", () => {
    expect(() => built("Why now")).toThrow("Title: draw shape with a part")
  })

  it.each([
    ["an empty title, whose span would end at 0", ""],
    ["a title with a line break, which would draw two lines in one paragraph", "Two\nlines"],
  ])("refuses %s, naming the field", (_, title) => {
    expect(() => built(title)).toThrow(BlockPropertyError)
    expect(() => built(title)).toThrow(expect.objectContaining({ field: "Title.text" }))
  })
})

describe("the origin a block drawn from data writes", () => {
  it.each([
    [
      "statement",
      { kicker: "  " },
      '{"block":"statement","props":{"kicker":"  ","statement":"We need $14M to open 40 stores in Benelux by the end of Q3 2027","support":"Payback in 26 months at today\'s Nordic store margins"}}',
    ],
    [
      "hero-picture",
      { side: "top" },
      '{"block":"hero-picture","props":{"picture":"","kicker":"Hamburg terminal visit","headline":"Altenwerder works through the night","side":"top"}}',
    ],
    [
      "picture-with-caption",
      { title: "Port" },
      '{"block":"picture-with-caption","props":{"title":"Port","picture":"","caption":"A container ship loads under floodlit cranes at dusk in the Port of Rotterdam, seen from across the harbour.","shape":"rectangle"}}',
    ],
  ])("holds the bytes main wrote for %s given %j, with no version", (name, props, bytes) => {
    const tree = block(name, props, deck)
    expect(JSON.stringify((tree.props as { readonly origin?: unknown }).origin)).toBe(bytes)
  })
})
