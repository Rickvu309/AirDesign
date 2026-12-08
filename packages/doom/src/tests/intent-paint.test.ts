import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/intent-read.js"
import { readIntent } from "../intents/intent-read.js"
import { compileIntent } from "../intents/intent-compile.js"
import { agentDeck, build, minter, started } from "../testing/agent-fixtures.js"
import { propOf } from "../model/doom-walk.js"
import type { Doom } from "../model/doom.js"
import { hex, ids, land, sampleDeck } from "../testing/sample-deck.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { resolvePaints } from "../layout/resolve-paint.js"
import { readPaint } from "../model/paint.js"
import { testTheme } from "../testing/theme.js"

const ink = hex(0x102030)

const set = (target: string, look: Record<string, unknown>): Intent => ({ op: "update", target, ...look }) as Intent
const at = (doom: Doom, id: string) => doom.nodes.get(id as never)!
const photo = (fit: "fill" | "fit" | "tile" = "fill") => [{ kind: "image" as const, asset: "a".repeat(64), fit }]

describe("paint an agent sets the way the panel's colour, fill, picture and border controls do", () => {
  it("writes a theme colour lighter or darker by a percent, and reads it back the same way", () => {
    const doom = build(agentDeck(), set(ids.title, { color: "accent1+40", stroke: "text-25" }))
    expect(propOf(at(doom, ids.title), "text")!.spans).toEqual([{ end: 7, color: { var: "accent1", tint: 0.4 } }])
    expect(propOf(at(doom, ids.title), "strokes")).toEqual([{ kind: "solid", color: { var: "text", tint: -0.25 } }])
  })

  it("writes a linear or radial gradient through its colours, evenly spaced, and reads it back", () => {
    let doom = build(agentDeck(), set(ids.card, { fill: { gradient: ["accent1", "accent2+40", ink], angle: 90 } }))
    expect(propOf(at(doom, ids.card), "fills")).toEqual([
      {
        kind: "gradient",
        shape: "linear",
        angle: 90,
        stops: [
          { at: 0, color: { var: "accent1" } },
          { at: 0.5, color: { var: "accent2", tint: 0.4 } },
          { at: 1, color: ink },
        ],
      },
    ])
    doom = build(doom, set(ids.card, { fill: { gradient: ["accent1", "background"], radial: true } }))
    expect(propOf(at(doom, ids.card), "fills")).toMatchObject([{ kind: "gradient", shape: "radial", angle: 0 }])
  })

  it("sets how a picture sits in its layer, and refuses fit on a layer with no picture", () => {
    const pictured = started(land(sampleDeck(), [{ node: ids.title, prop: "fills", value: photo() }]))
    const doom = build(pictured, set(ids.title, { fit: "tile" }))
    expect(propOf(at(doom, ids.title), "fills")).toEqual(photo("tile"))
    expect(compileIntent(agentDeck(), set(ids.card, { fit: "fit" }), minter(), placement, starts)).toMatchObject({
      refused: "shape",
      field: "fit",
    })
  })

  it("recolors a picture in one template colour that follows the theme, and takes the recolor off with none", () => {
    const pictured = started(land(sampleDeck(), [{ node: ids.title, prop: "fills", value: photo("fit") }]))
    let doom = build(pictured, set(ids.title, { recolor: "text2" }))
    expect(propOf(at(doom, ids.title), "fills")).toEqual([{ ...photo("fit")[0], recolor: { var: "text2" } }])
    expect(resolvePaints(propOf(at(doom, ids.title), "fills"), testTheme)).toEqual([
      { ...photo("fit")[0], recolor: testTheme.colors.text2, opacity: 1 },
    ])
    doom = build(doom, set(ids.title, { recolor: ink, fit: "fill" }))
    expect(propOf(at(doom, ids.title), "fills")).toEqual([{ ...photo("fill")[0], recolor: ink }])
    doom = build(doom, set(ids.title, { recolor: "none" }))
    expect(propOf(at(doom, ids.title), "fills")).toEqual(photo("fill"))
    expect(compileIntent(agentDeck(), set(ids.card, { recolor: "text" }), minter(), placement, starts)).toMatchObject({
      refused: "shape",
      field: "recolor",
    })
    expect(() => readPaint({ ...photo()[0], recolor: { var: "text2", tint: 0.4 } })).not.toThrow()
    expect(() => readPaint({ ...photo()[0], recolor: "white" })).toThrow()
  })

  it("crops a picture by the sides cut in percent, reads the crop back, and drops it when the fit changes", () => {
    const pictured = started(land(sampleDeck(), [{ node: ids.title, prop: "fills", value: photo() }]))
    let doom = build(pictured, set(ids.title, { crop: { left: 10, top: 0, right: 30, bottom: 25 } }))
    expect(propOf(at(doom, ids.title), "fills")).toEqual([
      { kind: "image", asset: "a".repeat(64), fit: "crop", crop: { x: 0.1, y: 0, w: 0.6, h: 0.75 } },
    ])
    doom = build(doom, set(ids.title, { fit: "crop" }))
    expect(propOf(at(doom, ids.title), "fills")).toMatchObject([{ fit: "crop", crop: { x: 0.1, w: 0.6 } }])
    doom = build(doom, set(ids.title, { fit: "fill" }))
    expect(propOf(at(doom, ids.title), "fills")).toEqual(photo())
  })

  it("sets the crop mode alone, with the whole picture still showing, and reads it as crop", () => {
    const pictured = started(land(sampleDeck(), [{ node: ids.title, prop: "fills", value: photo() }]))
    const doom = build(pictured, set(ids.title, { fit: "crop" }))
    expect(propOf(at(doom, ids.title), "fills")).toEqual([{ kind: "image", asset: "a".repeat(64), fit: "crop" }])
  })

  it("refuses a crop on a layer with no picture, one that cuts a whole axis, and one that is not sides", () => {
    expect(
      compileIntent(agentDeck(), set(ids.card, { crop: { left: 10 } }), minter(), placement, starts),
    ).toMatchObject({
      refused: "shape",
      field: "crop",
    })
    const pictured = started(land(sampleDeck(), [{ node: ids.title, prop: "fills", value: photo() }]))
    expect(
      compileIntent(pictured, set(ids.title, { fit: "tile", crop: { left: 10 } }), minter(), placement, starts),
    ).toMatchObject({
      refused: "shape",
      field: "crop",
    })
    for (const crop of [
      { left: 50, right: 50 },
      { top: 99.5, bottom: 1 },
      { left: -1 },
      { left: 100 },
      { sideways: 4 },
      [10, 0, 0, 0],
      {},
    ])
      expect(readIntent(set(ids.title, { crop }))).toMatchObject({ refused: "shape" })
  })

  it("sets an outline's dash, drawing a thin outline when there was none", () => {
    const doom = build(agentDeck(), set(ids.card, { stroke: "accent1", dash: "dot" }))
    expect(propOf(at(doom, ids.card), "stroke")).toMatchObject({ dash: "dot", weight: 2 })
    const again = build(doom, set(ids.card, { dash: "dash" }))
    expect(propOf(at(again, ids.card), "stroke")).toMatchObject({ dash: "dash", weight: 2 })
  })

  it("wraps a gradient angle onto the circle as the panel does, so 400 is 40 and -10 is 350", () => {
    for (const [typed, saved] of [
      [400, 40],
      [-10, 350],
      [720, 0],
      [359.6, 0],
      [-0.5, 0],
    ] as const) {
      const read = readIntent(set(ids.card, { fill: { gradient: ["accent1", "accent2"], angle: typed } }))
      const doom = build(agentDeck(), read as Intent)
      expect(propOf(at(doom, ids.card), "fills")).toMatchObject([{ kind: "gradient", angle: saved }])
    }
  })

  it("refuses a tint past a whole step, a gradient of one colour, and an unknown dash or fit", () => {
    for (const look of [
      { color: "accent1+101" },
      { color: "accent1+" },
      { color: "accent9+10" },
      { fill: { gradient: ["accent1"] } },
      { fill: { gradient: ["accent1", "accent2"], angle: Number.POSITIVE_INFINITY } },
      { fill: { gradient: ["accent1", "accent2"], angle: "90" } },
      { dash: "wavy" },
      { fit: "stretch" },
    ])
      expect(readIntent(set(ids.title, look))).toMatchObject({ refused: "shape" })
  })
})
