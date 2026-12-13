import { pathArea } from "./testing/path-area.js"
import { describe, expect, it } from "vitest"
import { pathSegments } from "../layout/index.js"
import { subpathsOf } from "./flatten.js"
import { clipPath, combinePaths, offsetPath, pathIslands, simplifyPath } from "./path-ops.js"

const square = (x: number, y: number, s: number) => `M${x} ${y}H${x + s}V${y + s}H${x}Z`
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`

describe("combinePaths", () => {
  it("adds, cuts, overlaps and excludes two squares that share part of an edge", () => {
    const a = square(0, 0, 10)
    const b = square(5, 5, 10)
    expect(pathArea(combinePaths("union", [a, b]))).toBeCloseTo(175)
    expect(pathArea(combinePaths("intersect", [a, b]))).toBeCloseTo(25)
    expect(pathArea(combinePaths("subtract", [a, b]))).toBeCloseTo(75)
    expect(pathArea(combinePaths("exclude", [a, b]))).toBeCloseTo(150)
    expect(pathArea(combinePaths("union", [square(0, 0, 10), square(10, 0, 10)]))).toBeCloseTo(200)
    expect(pathIslands(combinePaths("union", [square(0, 0, 10), square(10, 0, 10)]))).toHaveLength(1)
    expect(pathArea(combinePaths("union", [square(0, 0, 10), square(0, 0, 10)]))).toBeCloseTo(100)
    expect(combinePaths("subtract", [square(0, 0, 10), square(0, 0, 10)])).toBe("")
    expect(combinePaths("subtract", [square(0, 0, 10), square(0.001, 0, 10)])).toBe("")
  })

  it("cuts a hole that stays a hole under the nonzero rule and keeps curves as curves", () => {
    const ring = combinePaths("subtract", [circle(50, 50, 40), circle(50, 50, 20)])
    expect(pathArea(ring)).toBeCloseTo(Math.PI * (1600 - 400), -1)
    expect(pathIslands(ring)).toHaveLength(1)
    expect(pathSegments(ring).filter((s) => s.kind === "cubic").length).toBeLessThan(40)
    const island = combinePaths("union", [ring, circle(50, 50, 5)])
    expect(pathIslands(island)).toHaveLength(2)
  })

  it("treats outlines that only touch at a corner as two pieces of one fill", () => {
    const touching = combinePaths("union", [square(0, 0, 10), square(10, 10, 10)])
    expect(pathArea(touching)).toBeCloseTo(200)
  })

  it("resolves a self-crossing outline by the nonzero rule", () => {
    const star = "M50 0L79 90L2 35H98L21 90Z"
    expect(pathArea(combinePaths("intersect", [star, square(45, 40, 10)]))).toBeCloseTo(100)
    expect(pathIslands(combinePaths("union", [star]))).toHaveLength(1)
  })
})

describe("offsetPath", () => {
  it("grows and shrinks a square with round, miter and bevel joins", () => {
    const s = square(0, 0, 100)
    expect(pathArea(offsetPath(s, 10, { join: "miter" }))).toBeCloseTo(120 * 120, -1)
    expect(pathArea(offsetPath(s, 10, { join: "round" }))).toBeCloseTo(100 * 100 + 4 * 1000 + Math.PI * 100, -1)
    expect(pathArea(offsetPath(s, 10, { join: "bevel" }))).toBeCloseTo(120 * 120 - 4 * 50, -1)
    expect(pathArea(offsetPath(s, -10))).toBeCloseTo(80 * 80, -1)
    expect(offsetPath(s, -60)).toBe("")
  })

  it("outlines an open stroke into a fillable shape with its caps", () => {
    expect(pathArea(offsetPath("M0 0H100", 5, { cap: "square" }))).toBeCloseTo(1100, -1)
    expect(pathArea(offsetPath("M0 0H100", 5))).toBeCloseTo(1000 + Math.PI * 25, -1)
    const rim = combinePaths("subtract", [
      offsetPath(square(0, 0, 100), 5, { join: "miter" }),
      offsetPath(square(0, 0, 100), -5),
    ])
    expect(pathArea(rim)).toBeCloseTo(110 * 110 - 90 * 90, -1)
    expect(pathArea(offsetPath("M0 0H100", 5, { cap: "butt" }))).toBeCloseTo(1000, -1)
  })

  it("outlines a curved stroke without slivers at the joints", () => {
    const outline = offsetPath("M50 200C120 60 180 340 250 200S330 120 360 220", 18)
    expect(pathIslands(outline)).toHaveLength(1)
    const [ring] = subpathsOf(pathSegments(outline), 0.01)
    const points = ring!.points
    const reversals = points.filter((b, i) => {
      const a = points[(i + points.length - 1) % points.length]!
      const c = points[(i + 1) % points.length]!
      const turn = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)
      return turn < -0.9 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y)
    })
    expect(reversals).toEqual([])
  })
})

describe("clipPath", () => {
  it("keeps a fill inside or outside an outline", () => {
    expect(pathArea(clipPath(square(0, 0, 10), square(5, 0, 10)))).toBeCloseTo(50)
    expect(pathArea(clipPath(square(0, 0, 10), square(5, 0, 10), { keep: "outside" }))).toBeCloseTo(50)
  })

  it("cuts open lines at the outline and keeps them open", () => {
    const lines = clipPath("M-10 5H30M-10 8H30", square(0, 0, 10), { lines: true })
    const segments = pathSegments(lines)
    expect(segments.some((s) => s.kind === "close")).toBe(false)
    const xs = segments.flatMap((s) => (s.kind === "close" ? [] : [Math.round(s.to.x)]))
    expect(xs).toEqual([0, 10, 0, 10])
    const outside = pathSegments(clipPath("M-10 5H30", square(0, 0, 10), { keep: "outside", lines: true }))
    expect(outside.filter((s) => s.kind === "move")).toHaveLength(2)
  })
})

describe("simplifyPath", () => {
  it("drops points within the tolerance and keeps corners", () => {
    const wobble =
      "M0 0" + Array.from({ length: 50 }, (_, i) => `L${i * 2 + 2} ${(i % 2) * 0.01}`).join("") + "L100 100"
    const simple = simplifyPath(wobble, 0.1)
    expect(pathSegments(simple).length).toBeLessThan(6)
    expect(simple.length).toBeLessThan(wobble.length / 5)
    expect(pathArea(simplifyPath(square(0, 0, 10), 0.1))).toBeCloseTo(100)
  })
})
