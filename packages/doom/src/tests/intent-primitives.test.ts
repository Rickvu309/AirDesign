import { describe, expect, it } from "vitest"

import { compileIntent, intentsSchema, readIntent, type Intent } from "../intents/index.js"
import { agentDeck, apply, build, lastChild, minter, titledSlide } from "../testing/agent-fixtures.js"
import { childrenOf, limits, propOf } from "../model/index.js"
import { ids, theme } from "../testing/sample-deck.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { measureWith, solveLayout } from "../index.js"

const slide = ids.slide
const box = { x: 80, y: 200, w: 1200, h: 600 }
const set = (target: string, look: Record<string, unknown>): Intent => ({ op: "update", target, ...look }) as Intent
const add = (more: Record<string, unknown>): Intent => {
  const read = readIntent({ op: "insert", parent: slide, ...more })
  if ("refused" in read) throw new Error(JSON.stringify(read))
  return read
}
const fill = { w: "fill", h: "fill" }
const refusalOf = (intent: Intent) => compileIntent(agentDeck(), intent, minter(), placement, starts)

describe("a grid frame", () => {
  it("places each child in its cell, with fr, px and hug tracks", () => {
    const mint = minter("a")
    const framed = build(
      agentDeck(),
      add({
        kind: "frame",
        box,
        layout: "grid",
        columns: [{ fr: 1 }, { fr: 2 }],
        rows: [{ px: 200 }, { fr: 1 }],
        gap: 0,
      }),
      mint,
    )
    const grid = lastChild(framed, slide)
    expect(propOf(grid, "layout")).toEqual({
      mode: "grid",
      columns: [{ fr: 1 }, { fr: 2 }],
      rows: [{ px: 200 }, { fr: 1 }],
      gap: 0,
      padding: { t: 0, r: 0, b: 0, l: 0 },
    })
    const wide = build(
      framed,
      add({
        kind: "shape",
        parent: grid.id,
        box: { x: 0, y: 0, w: 10, h: 10 },
        cell: { row: 1, col: 0, colSpan: 2 },
        sizing: fill,
      }),
      mint,
    )
    const corner = build(
      wide,
      add({
        kind: "shape",
        parent: grid.id,
        box: { x: 0, y: 0, w: 10, h: 10 },
        cell: { row: 0, col: 1 },
        sizing: fill,
      }),
      mint,
    )
    const [span, right] = childrenOf(corner, grid.id)
    expect(propOf(span!, "cell")).toEqual({ row: 1, col: 0, colSpan: 2 })
    const laid = solveLayout(corner, slide, measureWith({}))
    expect(laid.get(span!.id)).toMatchObject({ x: 0, y: 200, w: 1200, h: 400 })
    expect(laid.get(right!.id)).toMatchObject({ x: 400, y: 0, w: 800, h: 200 })
  })

  it("takes a count as that many equal columns, and keeps tracks when only the gap changes", () => {
    const doom = build(agentDeck(), add({ kind: "frame", box, layout: "grid", columns: 3, rows: 2 }))
    const grid = lastChild(doom, slide)
    const gapped = build(doom, set(grid.id, { gap: 24, padding: 8 }))
    expect(propOf(gapped.nodes.get(grid.id)!, "layout")).toMatchObject({
      mode: "grid",
      columns: [{ fr: 1 }, { fr: 1 }, { fr: 1 }],
      rows: [{ fr: 1 }, { fr: 1 }],
      gap: 24,
      padding: { t: 8, r: 8, b: 8, l: 8 },
    })
    const row = build(gapped, set(grid.id, { layout: "row" }))
    expect(propOf(row.nodes.get(grid.id)!, "layout")).toMatchObject({ mode: "row", align: "top-left" })
  })

  it("groups layers into a grid, and puts a child back in order when its cell is cleared", () => {
    const mint = minter("a")
    const one = build(agentDeck(), add({ kind: "shape", box: { x: 0, y: 0, w: 10, h: 10 } }), mint)
    const first = lastChild(one, slide)
    const two = build(one, add({ kind: "shape", box: { x: 20, y: 0, w: 10, h: 10 } }), mint)
    const second = lastChild(two, slide)
    const grouped = build(
      two,
      { op: "group", targets: [first.id, second.id], layout: "grid", columns: 2, rows: 1 } as Intent,
      mint,
    )
    const grid = lastChild(grouped, slide)
    expect(propOf(grid, "layout")).toMatchObject({ mode: "grid", columns: [{ fr: 1 }, { fr: 1 }], rows: [{ fr: 1 }] })
    const celled = build(grouped, set(second.id, { cell: { row: 0, col: 0 } }))
    expect(propOf(celled.nodes.get(second.id)!, "cell")).toEqual({ row: 0, col: 0 })
    const cleared = build(celled, set(second.id, { cell: "none" }))
    expect(propOf(cleared.nodes.get(second.id)!, "cell")).toBeUndefined()
  })

  it("places the next child after an oversized stored span, and bounds the span an agent asks for", () => {
    const mint = minter("a")
    const framed = build(agentDeck(), add({ kind: "frame", box, layout: "grid", columns: 2, rows: 1 }), mint)
    const grid = lastChild(framed, slide)
    const one = build(framed, add({ kind: "shape", parent: grid.id, box: { x: 0, y: 0, w: 10, h: 10 } }), mint)
    const wide = lastChild(one, grid.id)
    const spanned = apply(one, [
      { node: wide.id, prop: "cell", value: { row: 0, col: 0, rowSpan: 1_000, colSpan: 1_000 } },
    ])
    const two = build(spanned, add({ kind: "shape", parent: grid.id, box: { x: 0, y: 0, w: 10, h: 10 } }), mint)
    const second = lastChild(two, grid.id)
    const laid = solveLayout(two, slide, measureWith({}))
    const span = laid.get(wide.id)!
    expect(laid.get(second.id)!.y).toBeGreaterThanOrEqual(span.y + span.h)
    expect(readIntent({ op: "update", target: ids.card, cell: { row: 0, col: 0, rowSpan: 65 } })).toMatchObject({
      field: "cell.rowSpan",
    })
    expect(readIntent({ op: "update", target: ids.card, cell: { row: 0, col: 24 } })).toMatchObject({
      field: "cell.col",
    })
  })

  it("places an automatic child below every row a tall span covers", () => {
    const mint = minter("a")
    const framed = build(
      agentDeck(),
      add({ kind: "frame", box, layout: "grid", columns: 1, rows: [{ px: 100 }], gap: 0 }),
      mint,
    )
    const grid = lastChild(framed, slide)
    const tall = build(
      framed,
      add({
        kind: "shape",
        parent: grid.id,
        box: { x: 0, y: 0, w: 10, h: 300 },
        cell: { row: 0, col: 0, rowSpan: 4 },
        sizing: fill,
      }),
      mint,
    )
    const spanning = lastChild(tall, grid.id)
    const after = build(tall, add({ kind: "shape", parent: grid.id, box: { x: 0, y: 0, w: 10, h: 10 } }), mint)
    const laid = solveLayout(after, slide, measureWith({}))
    const top = laid.get(spanning.id)!
    expect(laid.get(lastChild(after, grid.id).id)!.y).toBeGreaterThanOrEqual(top.y + top.h)
  })

  it("refuses a grid without tracks, tracks on a row, and flow fields on a grid", () => {
    expect(refusalOf(add({ kind: "frame", box, layout: "grid", columns: 2 }))).toMatchObject({
      field: "rows",
      expect: { code: "grid-tracks" },
    })
    expect(refusalOf(add({ kind: "frame", box, layout: "row", columns: 2 }))).toMatchObject({
      field: "columns",
      expect: { code: "grid-tracks" },
    })
    expect(refusalOf(add({ kind: "frame", box, layout: "grid", columns: 2, rows: 2, wrap: true }))).toMatchObject({
      field: "wrap",
      expect: { code: "flow-layout" },
    })
    expect(refusalOf(add({ kind: "frame", box, layout: "none", wrap: true }))).toMatchObject({
      field: "wrap",
      expect: { code: "needs-layout" },
    })
    expect(refusalOf(add({ kind: "frame", box, columns: 2 }))).toMatchObject({
      field: "columns",
      expect: { code: "needs-layout" },
    })
    expect(readIntent({ op: "update", target: ids.card, columns: 25 })).toMatchObject({ field: "columns" })
    expect(readIntent({ op: "update", target: ids.card, cell: { row: -1, col: 0 } })).toMatchObject({
      field: "cell.row",
    })
  })
})

describe("a row frame", () => {
  it("wraps, and takes a nine-point place beside the old horizontal words", () => {
    const doom = build(agentDeck(), add({ kind: "frame", box, layout: "row", wrap: true, align: "bottom-right" }))
    const row = lastChild(doom, slide)
    expect(propOf(row, "layout")).toMatchObject({ mode: "row", wrap: true, align: "bottom-right" })
    const centred = build(doom, set(row.id, { align: "center" }))
    expect(propOf(centred.nodes.get(row.id)!, "layout")).toMatchObject({ wrap: true, align: "bottom-center" })
    const unwrapped = build(centred, set(row.id, { wrap: false }))
    expect(propOf(unwrapped.nodes.get(row.id)!, "layout")).toMatchObject({ wrap: false })
  })
})

describe("a layer's sizing", () => {
  it("merges the sides given onto the sizing it holds, with limits", () => {
    const mint = minter("a")
    const framed = build(agentDeck(), add({ kind: "frame", box, layout: "column" }), mint)
    const column = lastChild(framed, slide)
    const worded = build(framed, add({ kind: "text", parent: column.id, text: "Plan" }), mint)
    const words = lastChild(worded, column.id)
    expect(propOf(words, "sizing")).toEqual({ w: "fill", h: "hug" })
    const capped = build(worded, set(words.id, { sizing: { w: "hug", maxW: 400 } }))
    expect(propOf(capped.nodes.get(words.id)!, "sizing")).toEqual({ w: "hug", h: "hug", maxW: 400 })
    const placed = build(
      worded,
      add({ kind: "text", parent: column.id, text: "Build", sizing: { h: "fixed", minH: 60 } }),
      mint,
    )
    expect(propOf(lastChild(placed, column.id), "sizing")).toEqual({ w: "fill", h: "fixed", minH: 60 })
  })
})

describe("a text box with a fixed height", () => {
  it("keeps the height asked for instead of following its words", () => {
    const doom = build(
      agentDeck(),
      add({ kind: "text", text: "Plan", box: { x: 80, y: 200, w: 400, h: 220 }, sizing: { h: "fixed" } }),
    )
    const words = lastChild(doom, slide)
    expect(propOf(words, "box")?.h).toBe(220)
    expect(propOf(words, "text")?.resize).toBe("fixed")
  })
})

describe("a title with a fixed height", () => {
  it("keeps the height asked for when it fills the slide's empty title", () => {
    const { doom, on } = titledSlide()
    const title = childrenOf(doom, on).find((node) => propOf(node, "role") === "title")!
    const read = readIntent({
      op: "insert",
      parent: on,
      kind: "text",
      textStyle: "title",
      text: "Plan",
      box: { x: 80, y: 60, w: 1200, h: 220 },
      sizing: { h: "fixed" },
    })
    if ("refused" in read) throw new Error(JSON.stringify(read))
    const filled = build(doom, read)
    const held = filled.nodes.get(title.id)!
    expect(propOf(held, "text")?.chars).toBe("Plan")
    expect(propOf(held, "box")?.h).toBe(220)
    expect(propOf(held, "text")?.resize).toBe("fixed")
  })
})

describe("paint", () => {
  it("stacks fills, the last on top, each with its own opacity", () => {
    const doom = build(
      agentDeck(),
      set(ids.card, {
        fill: [
          { image: "https://example.com/photo.jpg" },
          { gradient: ["text", "text"], angle: 90, opacity: 0.6 },
          { color: "accent1", opacity: 0.2 },
        ],
      }),
    )
    expect(propOf(doom.nodes.get(ids.card)!, "fills")).toEqual([
      { kind: "image", asset: "https://example.com/photo.jpg", fit: "fit" },
      {
        kind: "gradient",
        shape: "linear",
        angle: 90,
        stops: [
          { at: 0, color: { var: "text" } },
          { at: 1, color: { var: "text" } },
        ],
        opacity: 0.6,
      },
      { kind: "solid", color: { var: "accent1" }, opacity: 0.2 },
    ])
    const plain = build(doom, set(ids.card, { fill: "accent2" }))
    expect(propOf(plain.nodes.get(ids.card)!, "fills")).toEqual([{ kind: "solid", color: { var: "accent2" } }])
  })

  it("places a picture from the image in a stack, under its scrim", () => {
    const doom = build(
      agentDeck(),
      add({
        kind: "picture",
        box,
        fill: [{ image: "https://example.com/photo.jpg" }, { gradient: ["text", "background"], opacity: 0.5 }],
      }),
    )
    expect(propOf(lastChild(doom, slide), "fills")).toHaveLength(2)
    expect(refusalOf(add({ kind: "picture", box, fill: ["accent1"] }))).toMatchObject({
      expect: { code: "picture-fill" },
    })
  })

  it("rounds each corner on its own", () => {
    const doom = build(agentDeck(), set(ids.card, { radius: [24, 24, 0, 0] }))
    expect(propOf(doom.nodes.get(ids.card)!, "radius")).toEqual([24, 24, 0, 0])
    expect(readIntent({ op: "update", target: ids.card, radius: [1, 2, 3] })).toMatchObject({ field: "radius" })
  })

  it("draws only the stroke sides named, keeps them through a width change, and clears them", () => {
    const doom = build(agentDeck(), set(ids.card, { stroke: "accent1", strokeSides: { b: 4 } }))
    expect(propOf(doom.nodes.get(ids.card)!, "stroke")).toMatchObject({ sides: { b: 4 } })
    const wider = build(doom, set(ids.card, { strokeWidth: 3 }))
    expect(propOf(wider.nodes.get(ids.card)!, "stroke")).toMatchObject({ weight: 3, sides: { b: 4 } })
    const cleared = build(wider, set(ids.card, { strokeSides: "none" }))
    expect(propOf(cleared.nodes.get(ids.card)!, "stroke")).not.toHaveProperty("sides")
    expect(readIntent({ op: "update", target: ids.card, strokeSides: { t: 300 } })).toMatchObject({
      field: "strokeSides.t",
    })
  })
})

describe("effects", () => {
  it("writes a drop shadow and a background blur beside a named shadow, and clears each", () => {
    const lifted = build(agentDeck(), set(ids.card, { effect: "lifted" }))
    const doom = build(
      lifted,
      set(ids.card, {
        dropShadow: { color: "text", x: 0, y: 24, blur: 48, spread: -8, opacity: 0.18 },
        backgroundBlur: 20,
      }),
    )
    expect(propOf(doom.nodes.get(ids.card)!, "effects")).toEqual([
      ...theme().effectStyles.lifted.filter((effect) => effect.kind !== "dropShadow"),
      { kind: "backgroundBlur", radius: 20 },
      { kind: "dropShadow", color: { var: "text" }, x: 0, y: 24, blur: 48, spread: -8, opacity: 0.18 },
    ])
    const cleared = build(doom, set(ids.card, { dropShadow: "none", backgroundBlur: 0 }))
    expect(propOf(cleared.nodes.get(ids.card)!, "effects")).toEqual(
      theme().effectStyles.lifted.filter((effect) => effect.kind !== "dropShadow"),
    )
  })
})

describe("text placement", () => {
  it("splits a nine-point place into the horizontal and vertical align of the words", () => {
    const doom = build(agentDeck(), add({ kind: "shape", box, text: "Decision", align: "bottom-right" }))
    const text = propOf(lastChild(doom, slide), "text")!
    expect(text.alignV).toBe("bottom")
    expect(text.paras.every((para) => para.align === "right")).toBe(true)
  })
})

describe("a call's size", () => {
  it("takes up to five hundred changes", () => {
    expect(limits.batch).toBe(500)
    expect(intentsSchema.properties.changes.maxItems).toBe(500)
  })
})
