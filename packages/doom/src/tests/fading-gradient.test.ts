import { describe, expect, it } from "vitest"
import { type Intent, readIntent } from "../intents/index.js"
import { resolvePaints } from "../layout/index.js"
import { type Doom, type Paint, bindable, propOf, readPaint, straightStops } from "../model/index.js"
import { agentDeck, apply, build } from "../testing/agent-fixtures.js"
import { hex, ids } from "../testing/sample-deck.js"
import { testTheme } from "../testing/theme.js"

const white = hex(0xffffff)
const black = hex(0x000000)

const glow = {
  kind: "gradient",
  shape: "radial",
  angle: 0,
  stops: [
    { at: 0, color: white, opacity: 0.9 },
    { at: 1, color: white, opacity: 0 },
  ],
  center: { x: 0.3, y: 0.2 },
  radius: { x: 0.5, y: 0.25 },
} satisfies Paint

const fillsOf = (doom: Doom) => propOf(doom.nodes.get(ids.card), "fills")

describe("a gradient that fades to nothing", () => {
  it("is stored and read back whole, and a gradient without the fields gains none", () => {
    const { center: _center, radius: _radius, ...centred } = glow
    const plain: Paint = { ...centred, stops: glow.stops.map(({ at, color }) => ({ at, color })) }
    const held = apply(agentDeck(), [{ node: ids.card, prop: "fills", value: [glow, plain] }])
    expect(fillsOf(held)).toEqual([glow, plain])
    expect(resolvePaints(fillsOf(held), testTheme)).toEqual([
      { ...glow, opacity: 1 },
      { ...plain, opacity: 1 },
    ])
  })

  it("refuses an opacity outside 0 to 1, a radius of nothing and an unknown field", () => {
    for (const odd of [
      { stops: [{ at: 0, color: white, opacity: 1.1 }, glow.stops[1]] },
      { stops: [{ at: 0, color: white, opacity: -0.1 }, glow.stops[1]] },
      { stops: [{ at: 0, color: white, alpha: 0.5 }, glow.stops[1]] },
      { radius: { x: 0, y: 0.5 } },
      { center: { x: 0.5 } },
    ])
      expect(() => readPaint({ ...glow, ...odd }), JSON.stringify(odd)).toThrow()
  })

  it("is written by an operation, and a centre alone makes the gradient radial", () => {
    const fill = { gradient: [white, white], opacities: [0.9, 0], center: [0.3, 0.2], radius: [0.5, 0.25] }
    const read = readIntent({ op: "update", target: ids.card, fill })
    expect(fillsOf(build(agentDeck(), read as Intent))).toEqual([glow])
  })

  it("refuses an opacity missing for a colour and a radius of nothing", () => {
    const refusal = (fields: object) =>
      readIntent({ op: "update", target: ids.card, fill: { gradient: ["accent1", "text"], ...fields } })
    expect(refusal({ opacities: [1, 0.5, 0] })).toMatchObject({
      field: "fill.opacities",
      expect: { code: "gradient-opacities" },
    })
    expect(refusal({ radius: [0, 1] })).toMatchObject({ refused: "shape" })
  })

  it("lets an opacity variable drive a stop's opacity", () => {
    expect(bindable("opacity.200", "fills.0.stops.1.opacity")).toBe(true)
    expect(bindable("opacity.200", "strokes.0.stops.1.opacity")).toBe(true)
    expect(bindable("radius.card", "fills.0.stops.1.opacity")).toBe(false)
  })
})

describe("stops for a painter that mixes colour and opacity apart", () => {
  it("leaves opaque stops as they are", () => {
    const stops = [
      { at: 0.5, color: white },
      { at: 0.2, color: black },
    ]
    expect(straightStops(stops)).toBe(stops)
  })

  it("gives a clear stop the colour beside it, so white fades out without turning grey", () => {
    expect(
      straightStops([
        { at: 0, color: white },
        { at: 0.5, color: black, opacity: 0 },
        { at: 1, color: black },
      ]),
    ).toEqual([
      { at: 0, color: white },
      { at: 0.5, color: white, opacity: 0 },
      { at: 0.5, color: black, opacity: 0 },
      { at: 1, color: black },
    ])
  })

  it("weighs each colour by its opacity between two part-clear stops", () => {
    const mixed = straightStops([
      { at: 0, color: white, opacity: 0.75 },
      { at: 1, color: black, opacity: 0.25 },
    ])
    expect(mixed.find(({ at }) => at === 0.5)).toEqual({ at: 0.5, color: hex(0xbfbfbf), opacity: 0.5 })
  })
})
