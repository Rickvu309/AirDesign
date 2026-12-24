import type * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { paintXml } from "./pptx-draw.js"

type Gradient = Extract<doom.ResolvedPaint, { kind: "gradient" }>

const theme = { white: `#${"ff".repeat(3)}`, black: `#${"00".repeat(3)}` } as const

const written = (look: Partial<Gradient>) => {
  const paint: Gradient = {
    kind: "gradient",
    shape: "linear",
    angle: 0,
    stops: [
      { at: 0, color: theme.white },
      { at: 1, color: theme.black, opacity: 0 },
    ],
    opacity: 1,
    ...look,
  }
  const xml = paintXml(paint, 1, () => "")
  const stops = [...xml.matchAll(/<a:gs pos="(\d+)"><a:srgbClr val="(\w+)"(?:\/>|><a:alpha val="(\d+)"\/>)/g)].map(
    ([, pos, color, alpha]) => [Number(pos), color, alpha === undefined ? 100_000 : Number(alpha)],
  )
  return { stops, to: /<a:fillToRect[^>]*>/.exec(xml)?.[0] }
}

it("writes each stop's opacity as its alpha, times the paint's, in the colour it fades from", () => {
  expect(written({}).stops).toEqual([
    [0, "FFFFFF", 100_000],
    [100_000, "FFFFFF", 0],
  ])
  expect(written({ opacity: 0.5 }).stops[0]).toEqual([0, "FFFFFF", 50_000])
})

it("keeps a centred radial fill clear past the edge of its box", () => {
  const { stops, to } = written({ shape: "radial" })
  expect(stops).toEqual([
    [0, "FFFFFF", 100_000],
    [70_711, "FFFFFF", 0],
    [100_000, "FFFFFF", 0],
  ])
  expect(to).toBe('<a:fillToRect l="50000" t="50000" r="50000" b="50000"/>')
})

it("points an off-centre radial fill at its centre and ends it at its radius toward the far corner", () => {
  const { stops, to } = written({ shape: "radial", center: { x: 0.2, y: 0.4 }, radius: { x: 0.5, y: 0.5 } })
  expect(to).toBe('<a:fillToRect l="20000" t="40000" r="80000" b="60000"/>')
  expect(stops.map(([at]) => at)).toEqual([0, 50_000, 100_000])
})

it("cuts a radial fill wider than its box where the box ends", () => {
  const { stops } = written({ shape: "radial", radius: { x: Math.SQRT2, y: Math.SQRT2 } })
  expect(stops).toEqual([
    [0, "FFFFFF", 100_000],
    [100_000, "FFFFFF", 50_000],
  ])
})

it("still writes two stops when the whole box sits inside the first", () => {
  const stops = [
    { at: 0.5, color: theme.white, opacity: 0.5 },
    { at: 1, color: theme.white, opacity: 0 },
  ]
  expect(written({ shape: "radial", radius: { x: 4, y: 4 }, stops }).stops).toEqual([
    [0, "FFFFFF", 50_000],
    [100_000, "FFFFFF", 50_000],
  ])
})
