import { expect, it } from "vitest"
import { pathSegments } from "./path-segments.js"
import { pathRibbon } from "./path-ribbon.js"

const profile = { attack: 0.2, release: 0.3, swell: 0.45, bend: 0.5, grain: 0, bands: [] }
const taper = (d: string) => pathRibbon(pathSegments(d), profile, 4, 1)
it("pulls a straight stroke to both tips and keeps pressure continuous at segment joins", () => {
  const [stroke] = taper("M0 0H50H100")
  const points = stroke!.flatMap((s) => (s.kind === "close" ? [] : [s.to]))
  expect(points.filter((p) => p.x === 0 || p.x === 100).every((p) => p.y === 0)).toBe(true)
  expect(Math.max(...points.filter((p) => p.x === 50).map((p) => p.y))).toBeGreaterThan(1.7)
})

it("keeps a closed contour joined across its start and bounds the corners", () => {
  const [stroke] = taper("M10 10H90V90H10Z")
  const points = stroke!.flatMap((s) => (s.kind === "close" ? [] : [s.to]))
  expect(points.some((p) => p.x < 10 && p.y < 10)).toBe(true)
  expect(points.some((p) => p.x > 10 && p.y > 10 && p.x < 14 && p.y < 14)).toBe(true)
  expect(points.every((p) => p.x >= 6 && p.y >= 6 && p.x <= 94 && p.y <= 94)).toBe(true)
})

it("refuses zero-length or excessive outlines", () => {
  expect(taper("M0 0L0 0")).toEqual([])
  expect(taper("M0 0C0 1e99 1e99 0 10 0")).toEqual([])
})

it("leaves ink on each short flick even inside a compound path", () => {
  const strokes = taper("M0 0H2M0 2H2")
  expect(strokes).toHaveLength(2)
  for (const [i, stroke] of strokes.entries()) {
    expect(stroke.some((s) => s.kind !== "close" && s.to.y > 2 * i)).toBe(true)
  }
})
