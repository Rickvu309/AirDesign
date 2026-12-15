import { describe, expect, it } from "vitest"
import { blueHex, redHex } from "./testing/colors-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"

const white = [255, 255, 255]
const red = [255, 0, 0]

describe("fills", () => {
  it("paints the slide background across the page", async () => {
    const { at } = await show([], [solid(blueHex)])
    expect([at(1, 1), at(399, 199)]).toEqual([
      [0, 0, 255],
      [0, 0, 255],
    ])
  })

  it("blends a fill at its opacity and stacks fills in order", async () => {
    const { at } = await show([
      node("half", { box: box(0, 0, 100, 100), fills: [solid(redHex, 0.5)] }),
      node("stack", { box: box(200, 0, 100, 100), fills: [solid(redHex), solid(blueHex, 0.5)] }),
    ])
    expect(at(50, 50)[0]).toBe(255)
    expect(Math.abs(at(50, 50)[1] - 127.5)).toBeLessThan(1)
    expect(Math.abs(at(250, 50)[0] - 127.5)).toBeLessThan(1)
    expect(at(250, 50)[1]).toBe(0)
    expect(at(150, 50)).toEqual(white)
  })

  it("fills an ellipse, rounded corners and a preset inside their outline", async () => {
    const { at } = await show([
      node("ellipse", { box: box(0, 0, 100, 100), fills: [solid(redHex)], geometry: { kind: "ellipse" } }),
      node("round", { box: box(150, 0, 100, 100), fills: [solid(redHex)], radius: [40, 0, 0, 0] }),
      node("diamond", {
        box: box(300, 0, 100, 100),
        fills: [solid(redHex)],
        geometry: { kind: "preset", name: "diamond", adjust: [] },
      }),
    ])
    expect([at(50, 50), at(3, 3), at(152, 2), at(248, 2), at(350, 50), at(303, 3)]).toEqual([
      red,
      white,
      white,
      red,
      red,
      white,
    ])
  })

  it("punches an evenodd hole", async () => {
    const { at } = await show([
      node("ring", {
        box: box(0, 0, 100, 100),
        fills: [solid(redHex)],
        geometry: {
          kind: "path",
          d: "M0 0L100 0L100 100L0 100ZM25 25L75 25L75 75L25 75Z",
          fillRule: "evenodd",
        },
      }),
    ])
    expect(at(10, 10)).toEqual(red)
    expect(at(50, 50)).toEqual(white)
  })

  it("fills a path with its seam stroke only when it is fully opaque", async () => {
    const d = "M0 0L100 0L100 100Z"
    const { at } = await show([
      node("seamed", {
        box: box(0, 0, 100, 100),
        fills: [solid(redHex)],
        geometry: { kind: "path", d, fillStroke: true },
      }),
      node("plain", { box: box(200, 0, 100, 100), fills: [solid(redHex)], geometry: { kind: "path", d } }),
    ])
    expect([at(80, 20), at(20, 80), at(280, 20), at(220, 80)]).toEqual([red, white, red, white])
    expect([at(100, 50), at(300, 50)]).toEqual([red, white])
  })
})
