import { areaIdentities, pathArea } from "./testing/path-area.js"
import fc from "fast-check"
import { expect, it } from "vitest"
import { pathSegments } from "../layout/index.js"
import type { Point } from "../model/index.js"
import { subpathsOf, windingAt } from "./flatten.js"
import { clipPath, combinePaths, offsetPath, type PathOperation } from "./path-ops.js"

const point = (size: number, integer: boolean) =>
  integer
    ? fc.record({ x: fc.integer({ min: 0, max: size }), y: fc.integer({ min: 0, max: size }) })
    : fc.record({ x: fc.double({ min: 0, max: size, noNaN: true }), y: fc.double({ min: 0, max: size, noNaN: true }) })

const polygon = (integer: boolean) => fc.array(point(integer ? 12 : 100, integer), { minLength: 3, maxLength: 9 })
const shape = (integer: boolean) => fc.array(polygon(integer), { minLength: 1, maxLength: 2 })

const written = (rings: readonly (readonly Point[])[]) =>
  rings.map((ring) => "M" + ring.map((p) => p.x + " " + p.y).join("L") + "Z").join("")

const ringsOf = (d: string) => subpathsOf(pathSegments(d), 1e-3).map((s) => s.points)

function distance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

const clear = (p: Point, rings: readonly (readonly Point[])[], margin: number) =>
  rings.every((ring) => ring.every((a, i) => distance(p, a, ring[(i + 1) % ring.length]!) > margin))

const odd = (winding: number) => winding % 2 !== 0
const expected: Record<PathOperation, (a: number, b: number) => boolean> = {
  union: (a, b) => a !== 0 || b !== 0,
  intersect: (a, b) => a !== 0 && b !== 0,
  subtract: (a, b) => a !== 0 && b === 0,
  exclude: (a, b) => (a !== 0) !== (b !== 0),
  parity: (a, b) => odd(a) !== odd(b),
}

for (const integer of [true, false])
  it(`fills exactly the points each operation names, on ${integer ? "grid" : "random"} polygons`, () => {
    fc.assert(
      fc.property(
        shape(integer),
        shape(integer),
        fc.constantFrom<PathOperation>("union", "intersect", "subtract", "exclude", "parity"),
        fc.array(point(integer ? 12 : 100, false), { minLength: 40, maxLength: 40 }),
        (a, b, operation, samples) => {
          const result = ringsOf(combinePaths(operation, [written(a), written(b)]))
          const margin = integer ? 0.05 : 0.5
          for (const p of samples) {
            if (!clear(p, [...a, ...b], margin)) continue
            const want = expected[operation](windingAt(a, p), windingAt(b, p))
            expect(windingAt(result, p) !== 0, JSON.stringify({ p, operation })).toBe(want)
          }
        },
      ),
      { numRuns: 200 },
    )
  })

it("keeps the area identities within the drawing tolerance along every outline", () => {
  fc.assert(
    fc.property(shape(true), shape(true), (a, b) => {
      for (const { gap, allowed } of areaIdentities(written(a), written(b), 1e-3))
        expect(Math.abs(gap)).toBeLessThanOrEqual(allowed)
    }),
    { numRuns: 100 },
  )
})

it("grows every outline to cover it and shrinks it to fit inside", () => {
  fc.assert(
    fc.property(shape(false), fc.double({ min: 0.5, max: 8, noNaN: true }), (a, reach) => {
      const d = written(a)
      const area = pathArea(d)
      const grown = offsetPath(d, reach, { join: "miter" })
      const shrunk = offsetPath(d, -reach)
      expect(pathArea(grown)).toBeGreaterThanOrEqual(area - 1e-6)
      expect(pathArea(shrunk)).toBeLessThanOrEqual(area + 1e-6)
      expect(pathArea(combinePaths("subtract", [shrunk, d]))).toBeLessThan(area * 1e-3 + 1e-3)
      expect(pathArea(combinePaths("subtract", [d, grown]))).toBeLessThan(area * 1e-3 + 1e-3)
    }),
    { numRuns: 100 },
  )
})

it("outlines a stroke to exactly the points within half its width of the line", () => {
  fc.assert(
    fc.property(
      fc.array(point(100, false), { minLength: 2, maxLength: 8 }),
      fc.double({ min: 1, max: 20, noNaN: true }),
      fc.array(point(100, false), { minLength: 40, maxLength: 40 }),
      (line, width, samples) => {
        const d = "M" + line.map((p) => p.x + " " + p.y).join("L")
        const result = ringsOf(offsetPath(d, width / 2))
        for (const p of samples) {
          const gap = Math.min(...line.slice(1).map((b, i) => distance(p, line[i]!, b)))
          if (Math.abs(gap - width / 2) < 0.3) continue
          expect(windingAt(result, p) !== 0, JSON.stringify({ p, gap })).toBe(gap < width / 2)
        }
      },
    ),
    { numRuns: 60 },
  )
})

it("clips a field of small marks exactly, whether a mark is inside, outside, crossing or overlapping", () => {
  const mark = fc.record({
    x: fc.integer({ min: 0, max: 96 }),
    y: fc.integer({ min: 0, max: 96 }),
    size: fc.integer({ min: 1, max: 6 }),
  })
  fc.assert(
    fc.property(
      fc.array(mark, { minLength: 1, maxLength: 40 }),
      polygon(false),
      fc.boolean(),
      fc.array(point(100, false), { minLength: 40, maxLength: 40 }),
      (marks, outline, inside, samples) => {
        const squares = marks.map(({ x, y, size }) => [
          { x, y },
          { x: x + size, y },
          { x: x + size, y: y + size },
          { x, y: y + size },
        ])
        const result = ringsOf(clipPath(written(squares), written([outline]), { keep: inside ? "inside" : "outside" }))
        for (const p of samples) {
          if (!clear(p, [...squares, outline], 0.3)) continue
          const want = windingAt(squares, p) !== 0 && (windingAt([outline], p) !== 0) === inside
          expect(windingAt(result, p) !== 0, JSON.stringify(p)).toBe(want)
        }
      },
    ),
    { numRuns: 100 },
  )
})
