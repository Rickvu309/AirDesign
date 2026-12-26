import type * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { blackHex, blueHex, redHex, whiteHex } from "./testing/colors-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"

type Gradient = Extract<doom.ResolvedPaint, { kind: "gradient" }>

const fade = (look: Partial<Gradient> = {}): Gradient => ({
  kind: "gradient",
  shape: "linear",
  angle: 0,
  stops: [
    { at: 0, color: redHex },
    { at: 1, color: blackHex, opacity: 0 },
  ],
  opacity: 1,
  ...look,
})

const near = (a: readonly number[], b: readonly number[], by = 8) =>
  a.every((value, at) => Math.abs(value - b[at]!) <= by)

it("fades a fill to the art under it without passing through the clear stop's colour", async () => {
  const { at } = await show([node("fade", { box: box(0, 0, 200, 100), fills: [solid(blueHex), fade()] })])
  expect(near(at(1, 50), [255, 0, 0])).toBe(true)
  expect(near(at(100, 50), [128, 0, 128])).toBe(true)
  expect(near(at(198, 50), [0, 0, 255])).toBe(true)
})

it("multiplies a stop's opacity with the paint's", async () => {
  const { at } = await show([node("fade", { box: box(0, 0, 200, 100), fills: [fade({ opacity: 0.5 })] })])
  expect(near(at(1, 50), [255, 128, 128])).toBe(true)
  expect(near(at(100, 50), [255, 191, 191])).toBe(true)
})

it("places a radial fill by its centre and radius", async () => {
  const glow = fade({ shape: "radial", center: { x: 0.25, y: 0.5 }, radius: { x: 0.2, y: 0.4 } })
  const { at } = await show([node("glow", { box: box(0, 0, 200, 100), fills: [glow] })])
  expect(near(at(50, 50), [255, 0, 0], 12)).toBe(true)
  expect(near(at(70, 50), [255, 128, 128], 12)).toBe(true)
  expect(near(at(50, 70), [255, 128, 128], 12)).toBe(true)
  expect(at(100, 50)).toEqual([255, 255, 255])
})

it("fades a stroke along the stroke and paints nowhere else", async () => {
  const { at } = await show([
    node("ring", {
      box: box(50, 50, 100, 100),
      strokes: [fade()],
      stroke: { weight: 10, align: "center", dash: "solid" },
    }),
  ])
  expect(near(at(51, 100), [255, 0, 0], 16)).toBe(true)
  expect(near(at(100, 50), [255, 128, 128], 16)).toBe(true)
  expect(near(at(148, 100), [255, 255, 255], 16)).toBe(true)
  expect(at(100, 100)).toEqual([255, 255, 255])
})

it("casts an outline's shadow only as strong as the fill above it", async () => {
  const shadow = { kind: "dropShadow", color: blackHex, opacity: 1, x: 0, y: 60, blur: 0, spread: 0 } as const
  const { at } = await show([
    node("art", {
      box: box(0, 0, 200, 50),
      geometry: { kind: "path", d: "M0 0L200 0L200 50L0 50Z" },
      fills: [
        fade({
          stops: [
            { at: 0, color: whiteHex },
            { at: 1, color: whiteHex, opacity: 0 },
          ],
        }),
      ],
      effects: [shadow],
    }),
  ])
  expect(near(at(2, 85), [0, 0, 0], 12)).toBe(true)
  expect(near(at(100, 85), [128, 128, 128], 12)).toBe(true)
  expect(near(at(197, 85), [255, 255, 255], 12)).toBe(true)
})

it("keeps the last colour past a radial edge where two stops meet", async () => {
  const stops: Gradient["stops"] = [
    { at: 0, color: redHex },
    { at: 1, color: blackHex, opacity: 0.5 },
    { at: 1, color: blueHex },
  ]
  const spot = fade({ shape: "radial", stops, radius: { x: 0.2, y: 0.4 } })
  const { at } = await show([node("spot", { box: box(0, 0, 200, 100), fills: [spot] })])
  expect(near(at(101, 50), [255, 0, 0], 16)).toBe(true)
  expect(near(at(136, 50), [140, 128, 128], 20)).toBe(true)
  expect(at(150, 50)).toEqual([0, 0, 255])
  expect(at(5, 5)).toEqual([0, 0, 255])
})
