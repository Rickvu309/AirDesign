import { describe, expect, it } from "vitest"
import { pathOps } from "./svg-path.js"
import { redHex } from "./testing/colors-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"

const white = [255, 255, 255]
const red = [255, 0, 0]

const filled = (id: string, x: number, d: string) =>
  node(id, { box: box(x, 0, 100, 100), fills: [solid(redHex)], geometry: { kind: "path", d } })

describe("pathOps", () => {
  it("follows relative moves, lines, repeated pairs and closes back to the subpath start", () => {
    expect(pathOps("m10 10 h80 v80 l-40 0 -40 0z M0 0 L5 5")).toBe(
      "10 10 m 90 10 l 90 90 l 50 90 l 10 90 l h 0 0 m 5 5 l",
    )
  })

  it("reads arc flags written without separators, as minified icons write them", () => {
    expect(pathOps("M5 3a2 2 0 00-2 2v1")).toBe(pathOps("M5 3a2 2 0 0 0 -2 2v1"))
    expect(pathOps("M0 0a1 1 0 1110 0")).toBe(pathOps("M0 0a1 1 0 1 1 10 0"))
  })

  it("draws arcs, quadratics and smooth curves as cubics through the same ends", async () => {
    const { at } = await show([
      filled("arc", 0, "M0 50 A50 50 0 0 1 100 50 Z"),
      filled("relative-arc", 100, "M0 50 a50 50 0 0 0 100 0 Z"),
      filled("quad", 200, "M0 100 Q50 -100 100 100 Z"),
      filled("smooth", 300, "M0 50 C0 0 50 0 50 50 S100 100 100 50 Z"),
    ])
    expect([at(50, 10), at(50, 90), at(5, 5)]).toEqual([red, white, white])
    expect([at(150, 90), at(150, 10)]).toEqual([red, white])
    expect([at(250, 30), at(290, 30), at(205, 30)]).toEqual([red, white, white])
    expect([at(325, 30), at(375, 70), at(375, 30), at(325, 70)]).toEqual([red, red, white, white])
  })
})
