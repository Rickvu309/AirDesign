import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { blackHex, blueHex, greenHex, redHex } from "./testing/colors-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"

const white = [255, 255, 255]
const red = [255, 0, 0]
const blue = [0, 0, 255]

const redToBlue = (angle: number, shape: "linear" | "radial" = "linear", opacity = 1): doom.ResolvedPaint => ({
  kind: "gradient",
  shape,
  angle,
  stops: [
    { at: 0, color: redHex },
    { at: 1, color: blueHex },
  ],
  opacity,
})

const near = (a: readonly number[], b: readonly number[], by = 24) =>
  a.every((value, at) => Math.abs(value - b[at]!) <= by)

const shadow = (look: Partial<Extract<doom.ResolvedEffect, { color: string }>>): doom.ResolvedEffect => ({
  kind: "dropShadow",
  color: blackHex,
  opacity: 1,
  x: 0,
  y: 0,
  blur: 0,
  spread: 0,
  ...look,
})

describe("gradient fills", () => {
  it("runs a linear gradient along its angle, with zero pointing right and ninety pointing down", async () => {
    const { at } = await show([
      node("across", { box: box(0, 0, 100, 100), fills: [redToBlue(0)] }),
      node("down", { box: box(200, 0, 100, 100), fills: [redToBlue(90)] }),
    ])
    expect(near(at(2, 50), red)).toBe(true)
    expect(near(at(97, 50), blue)).toBe(true)
    expect(near(at(50, 2), at(50, 97), 4)).toBe(true)
    expect(near(at(250, 2), red)).toBe(true)
    expect(near(at(250, 97), blue)).toBe(true)
  })

  it("puts a radial gradient's first stop at the centre and its last on the box edge, and pads beyond", async () => {
    const { at } = await show([node("glow", { box: box(0, 0, 200, 100), fills: [redToBlue(0, "radial")] })])
    expect(near(at(100, 50), red)).toBe(true)
    expect(near(at(2, 50), blue)).toBe(true)
    expect(near(at(2, 2), blue)).toBe(true)
  })

  it("keeps a hard stop hard and fades the whole gradient at its opacity", async () => {
    const hard: doom.ResolvedPaint = {
      kind: "gradient",
      shape: "linear",
      angle: 0,
      stops: [
        { at: 0.5, color: redHex },
        { at: 0.5, color: blueHex },
      ],
      opacity: 1,
    }
    const { at } = await show([
      node("hard", { box: box(0, 0, 100, 100), fills: [hard] }),
      node("faded", { box: box(200, 0, 100, 100), fills: [redToBlue(0, "linear", 0.5)] }),
    ])
    expect([at(45, 50), at(55, 50)]).toEqual([red, blue])
    expect(near(at(202, 50), [255, 128, 128])).toBe(true)
  })

  it("paints a gradient stroke along the stroke and nowhere else", async () => {
    const { at } = await show([
      node("ring", {
        box: box(50, 50, 100, 100),
        strokes: [redToBlue(0)],
        stroke: { weight: 10, align: "center", dash: "solid" },
      }),
    ])
    expect(near(at(50, 100), red, 40)).toBe(true)
    expect(near(at(150, 100), blue, 40)).toBe(true)
    expect(at(100, 100)).toEqual(white)
  })
})

describe("masks and fades", () => {
  it("shows the layers after a half-faded mask at half strength inside it and not at all outside", async () => {
    const { at } = await show([
      node("mask", { box: box(0, 0, 100, 100), mask: true, opacity: 0.5, fills: [solid(greenHex)] }),
      node("shown", { box: box(0, 0, 200, 100), fills: [solid(redHex)] }),
    ])
    expect(near(at(50, 50), [255, 128, 128], 2)).toBe(true)
    expect(at(150, 50)).toEqual(white)
  })

  it("fades touching pie slices as one group so their shared edge leaves no seam", async () => {
    const slice = (id: string, d: string) =>
      node(id, {
        box: box(0, 0, 200, 200),
        opacity: 0.5,
        fills: [solid(blueHex)],
        geometry: { kind: "path", d, fillStroke: true },
      })
    const { at } = await show([slice("a", "M0 0L200 0L200 200Z"), slice("b", "M0 0L200 200L0 200Z")])
    expect(near(at(100, 100), [128, 128, 255], 2)).toBe(true)
    expect(near(at(150, 50), [128, 128, 255], 2)).toBe(true)
  })
})

describe("shadows", () => {
  it("casts a sharp drop shadow outside the box only, moved and grown by its spread", async () => {
    const { at } = await show([
      node("card", {
        box: box(50, 50, 100, 60),
        fills: [solid(redHex, 0.5)],
        effects: [shadow({ x: 20, y: 0, spread: 5 })],
      }),
    ])
    expect(at(170, 80)).toEqual([0, 0, 0])
    expect(at(180, 80)).toEqual(white)
    expect(near(at(140, 80), [255, 128, 128], 2)).toBe(true)
  })

  it("softens a blurred drop shadow from dark at the edge to clear far away", async () => {
    const { at } = await show([
      node("card", { box: box(50, 50, 100, 60), fills: [solid(redHex)], effects: [shadow({ blur: 20 })] }),
    ])
    const edge = at(152, 80)[0]
    expect(edge).toBeLessThan(200)
    expect(at(162, 80)[0]).toBeGreaterThan(edge)
    expect(at(185, 80)).toEqual(white)
  })

  it("paints an inner shadow above an opaque fill, along the edge it is cast from", async () => {
    const { at } = await show([
      node("well", {
        box: box(50, 50, 120, 80),
        fills: [solid(redHex)],
        effects: [shadow({ kind: "innerShadow", y: 10, blur: 8 })],
      }),
    ])
    expect(at(110, 53)[0]).toBeLessThan(150)
    expect(near(at(110, 120), [255, 0, 0], 3)).toBe(true)
    expect(at(110, 40)).toEqual(white)
  })

  it("shows an inner shadow through a clear fill along the edge it is cast from", async () => {
    const { at } = await show([
      node("well", {
        box: box(50, 50, 120, 80),
        fills: [solid(redHex, 0.2)],
        effects: [shadow({ kind: "innerShadow", y: 10, blur: 8 })],
      }),
    ])
    expect(at(110, 53)[0]).toBeLessThan(120)
    expect(near(at(110, 120), [255, 204, 204], 12)).toBe(true)
    expect(at(110, 40)).toEqual(white)
  })

  it("shows a wide soft shadow evenly through a clear outline body", async () => {
    const { at } = await show([
      node("clear", {
        box: box(60, -60, 280, 260),
        fills: [solid(blueHex, 0.5)],
        geometry: { kind: "path", d: "M140 0L173 98L280 100L195 162L226 260L140 200L54 260L85 162L0 100L107 98Z" },
        effects: [shadow({ y: 12, blur: 20, opacity: 0.6 })],
      }),
    ])
    const inside = [at(200, 60), at(170, 80), at(230, 80), at(200, 100), at(180, 110)]
    for (const pixel of inside) expect(near(pixel, inside[0]!, 6)).toBe(true)
  })

  it("shadows a star along its own outline rather than its box", async () => {
    const { at } = await show([
      node("tri", {
        box: box(50, 50, 100, 100),
        fills: [solid(blueHex)],
        geometry: { kind: "path", d: "M0 0L100 0L0 100Z" },
        effects: [shadow({ x: 10, y: 10, blur: 4 })],
      }),
    ])
    expect(at(80, 80)).toEqual(blue)
    expect(at(125, 125)[0]).toBeGreaterThan(200)
    expect(at(75, 135)[0]).toBeLessThan(100)
  })
})
