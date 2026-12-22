import { describe, expect, it } from "vitest"
import { type Intent, readIntent } from "../intents/index.js"
import { compileIntent } from "../intents/index.js"
import { agentDeck, build, lastChild, minter } from "../testing/agent-fixtures.js"
import { more, richDeck } from "../testing/rich-deck.js"
import { propOf } from "../model/index.js"
import { ids, land } from "../testing/sample-deck.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const slide = ids.slide
const set = (target: string, look: Record<string, unknown>): Intent => ({ op: "update", target, ...look }) as Intent
const refusal = (doom = richDeck(), change: Intent) => compileIntent(doom, change, minter(), placement, starts)

describe("a line's ends and route from an agent", () => {
  it("connects two layers with an elbow, each end on the side facing the other", () => {
    const made = lastChild(
      build(agentDeck(), {
        op: "insert",
        kind: "line",
        parent: slide,
        from: { layer: ids.card },
        to: { layer: ids.side },
        route: "elbow",
      } as Intent),
      slide,
    )
    expect(propOf(made, "geometry")).toMatchObject({
      start: { node: ids.card, site: "r" },
      end: { node: ids.side, site: "l" },
      route: "elbow",
    })
  })

  it("attaches a line's ends to layers' sides and changes its route", () => {
    const doom = build(
      richDeck(),
      set(more.line, { from: { layer: ids.card, side: "right" }, to: { layer: ids.side }, route: "elbow" }),
    )
    expect(propOf(doom.nodes.get(more.line)!, "geometry")).toEqual({
      kind: "line",
      start: { node: ids.card, site: "r" },
      end: { node: ids.side, site: "l" },
      route: "elbow",
      arrows: ["none", "none"],
    })
  })

  it("frees an end to a point and refuses an end on a layer it cannot hold", () => {
    const attached = build(richDeck(), set(more.line, { from: { layer: ids.card, side: "top" } }))
    const freed = build(attached, set(more.line, { from: { x: 10, y: 20 } }))
    expect(propOf(freed.nodes.get(more.line)!, "geometry")).toMatchObject({ start: { x: 10, y: 20 } })
    expect(refusal(richDeck(), set(more.line, { to: { layer: more.line } }))).toMatchObject({ field: "to" })
    expect(refusal(richDeck(), set(more.line, { to: { layer: more.titled } }))).toMatchObject({ field: "to" })
    expect(refusal(richDeck(), set(ids.card, { route: "curve" }))).toMatchObject({ field: "route" })
  })

  it("holds an end on any layer a person can attach to: text and icons too, never a locked one", () => {
    const text = build(
      richDeck(),
      set(more.line, { from: { layer: ids.title, side: "left" }, to: { layer: more.icon } }),
    )
    expect(propOf(text.nodes.get(more.line)!, "geometry")).toMatchObject({
      start: { node: ids.title, site: "l" },
      end: { node: more.icon, site: "l" },
    })
    const locked = land(richDeck(), [{ node: ids.card, prop: "locked", value: true }])
    expect(refusal(locked, set(more.line, { to: { layer: ids.card } }))).toMatchObject({ field: "to" })
    expect(refusal(locked, set(more.line, { to: { layer: ids.title } }))).toMatchObject({ field: "to" })
  })

  it("moves and resizes a free line through box and keeps the way it runs", () => {
    const rising = build(richDeck(), set(more.line, { from: { x: 100, y: 300 }, to: { x: 300, y: 100 } }))
    const ends = (doom: typeof rising) => {
      const geometry = propOf(doom.nodes.get(more.line)!, "geometry")
      return geometry?.kind === "line" ? [geometry.start, geometry.end] : []
    }
    expect(ends(build(rising, set(more.line, { box: { x: 50, y: 100 } })))).toEqual([
      { x: 50, y: 300 },
      { x: 250, y: 100 },
    ])
    expect(ends(build(rising, set(more.line, { box: { x: 0, y: 0, w: 400, h: 100 } })))).toEqual([
      { x: 0, y: 100 },
      { x: 400, y: 0 },
    ])
    const backward = build(richDeck(), set(more.line, { from: { x: 300, y: 100 }, to: { x: 100, y: 300 } }))
    expect(ends(build(backward, set(more.line, { box: { x: 0, y: 0 } })))).toEqual([
      { x: 200, y: 0 },
      { x: 0, y: 200 },
    ])
    const upright = build(richDeck(), set(more.line, { from: { x: 100, y: 100 }, to: { x: 100, y: 300 } }))
    expect(ends(build(upright, set(more.line, { box: { x: 10, y: 20 } })))).toEqual([
      { x: 10, y: 20 },
      { x: 10, y: 220 },
    ])
  })
})

describe("a connector's ends", () => {
  it("joins two shapes on a full slide with no box, spanning the centres of its ends", () => {
    const full = build(agentDeck(), {
      op: "insert",
      kind: "shape",
      parent: slide,
      box: { x: 0, y: 0, w: 1920, h: 1080 },
    })
    const one = build(
      full,
      { op: "insert", kind: "shape", parent: slide, box: { x: 100, y: 100, w: 200, h: 100 } },
      minter("b"),
    )
    const left = lastChild(one, slide).id
    const two = build(
      one,
      { op: "insert", kind: "shape", parent: slide, box: { x: 700, y: 400, w: 200, h: 100 } },
      minter("c"),
    )
    const right = lastChild(two, slide).id
    const made = lastChild(
      build(
        two,
        { op: "insert", kind: "line", parent: slide, from: { layer: left }, to: { layer: right, side: "left" } },
        minter("d"),
      ),
      slide,
    )
    expect(propOf(made, "geometry")).toMatchObject({ start: { node: left }, end: { node: right, site: "l" } })
    expect(propOf(made, "box")).toMatchObject({ x: 200, y: 150, w: 600, h: 300 })
  })

  it("leaves a side at a point along it and runs an elbow's middle leg in its lane", () => {
    const one = build(agentDeck(), {
      op: "insert",
      kind: "shape",
      parent: slide,
      box: { x: 100, y: 100, w: 400, h: 100 },
    })
    const top = lastChild(one, slide).id
    const two = build(
      one,
      { op: "insert", kind: "shape", parent: slide, box: { x: 700, y: 500, w: 200, h: 100 } },
      minter("b"),
    )
    const low = lastChild(two, slide).id
    const lined = build(
      two,
      {
        op: "insert",
        kind: "line",
        parent: slide,
        route: "elbow",
        lane: 420,
        from: { layer: top, side: "bottom", along: 0.75 },
        to: { layer: low, side: "top" },
      },
      minter("c"),
    )
    const line = lastChild(lined, slide)
    expect(propOf(line, "geometry")).toMatchObject({
      start: { node: top, site: "b", along: 0.75 },
      end: { node: low, site: "t" },
      route: "elbow",
      channels: [{ axis: "y", at: 420 }],
    })
    const moved = build(
      lined,
      { op: "update", target: line.id, lane: 380, from: { layer: top, side: "right" } },
      minter("d"),
    )
    expect(propOf(lastChild(moved, slide), "geometry")).toMatchObject({
      start: { node: top, site: "r" },
      channels: [{ axis: "x", at: 380 }],
    })
    expect(
      compileIntent(agentDeck(), { op: "insert", kind: "shape", parent: slide, lane: 10 }, minter(), placement, starts),
    ).toMatchObject({
      field: "lane",
    })
  })
})

describe("a line's label from an agent", () => {
  it("writes the words a line carries and where along its route they sit", () => {
    const made = lastChild(
      build(agentDeck(), {
        op: "insert",
        kind: "line",
        parent: slide,
        from: { layer: ids.card },
        to: { layer: ids.side },
        route: "elbow",
        text: "Sends orders [HTTPS]",
        labelAt: 0.3,
      } as Intent),
      slide,
    )
    expect(propOf(made, "text")).toMatchObject({
      chars: "Sends orders [HTTPS]",
      style: "caption",
      resize: "widthAndHeight",
    })
    expect(propOf(made, "geometry")).toMatchObject({ kind: "line", labelAt: 0.3 })
  })

  it("changes a line's words, style and place, and refuses a place off the route", () => {
    const worded = build(richDeck(), set(more.line, { text: "Reads", textStyle: "label", labelAt: 0.7 }))
    expect(propOf(worded.nodes.get(more.line)!, "text")).toMatchObject({
      chars: "Reads",
      style: "label",
      resize: "widthAndHeight",
    })
    expect(propOf(worded.nodes.get(more.line)!, "geometry")).toMatchObject({ labelAt: 0.7 })
    expect(readIntent(set(more.line, { labelAt: 2 }))).toMatchObject({ field: "labelAt" })
    expect(refusal(richDeck(), set(ids.card, { labelAt: 0.5 }))).toMatchObject({ field: "labelAt" })
  })
})
