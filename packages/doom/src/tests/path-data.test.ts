import { expect, it } from "vitest"

import { dataPath, pathSegments, segmentsPath, splinePath, type Point } from "../index.js"

const pump = [48, 46, 42, 35, 25, 12].map((head, at) => ({ x: at * 200, y: 900 - head * 18 }))

function turns(points: readonly Point[], segments: readonly ReturnType<typeof dataPath>[number][]) {
  const spots = segments.flatMap((segment, at) => {
    if (segment.kind !== "cubic") return []
    const from = points[at - 1]!
    return Array.from({ length: 24 }, (_, step) => {
      const t = step / 24
      const u = 1 - t
      const mix = (axis: "x" | "y") =>
        u ** 3 * from[axis] +
        3 * u * u * t * segment.c1[axis] +
        3 * u * t * t * segment.c2[axis] +
        t ** 3 * segment.to[axis]
      return { x: mix("x"), y: mix("y") }
    })
  })
  const signs = spots.slice(2).map((to, at) => {
    const [a, b] = [spots[at]!, spots[at + 1]!]
    const turn = (b.x - a.x) * (to.y - b.y) - (b.y - a.y) * (to.x - b.x)
    return Math.abs(turn) < 1e-6 ? 0 : Math.sign(turn)
  })
  const bent = signs.filter((sign) => sign !== 0)
  return { spots, flips: bent.filter((sign, at) => at > 0 && sign !== bent[at - 1]).length }
}

it("bends one way between points that bend one way", () => {
  const drawn = dataPath(pump)
  expect(turns(pump, drawn).flips).toBe(0)
  expect(turns(pump, [{ kind: "move", to: pump[0]! }, ...splinePath(pump)]).flips).toBeGreaterThan(0)
  expect(drawn.map((segment) => (segment.kind === "close" ? undefined : segment.to))).toEqual(pump)
  expect(pathSegments(segmentsPath(drawn))).toHaveLength(pump.length)
})

it("never swings past the points it joins", () => {
  const steps = [0, 0, 90, 90, 40, 300].map((y, at) => ({ x: at * 100, y }))
  for (const { x, y } of turns(steps, dataPath(steps)).spots) {
    const at = Math.min(Math.floor(x / 100 + 1e-9), steps.length - 2)
    const [from, to] = [steps[at]!.y, steps[at + 1]!.y]
    expect(y).toBeGreaterThanOrEqual(Math.min(from, to) - 1e-6)
    expect(y).toBeLessThanOrEqual(Math.max(from, to) + 1e-6)
  }
})

it("joins two points with a straight line", () => {
  const [from, to] = [
    { x: 0, y: 0 },
    { x: 30, y: 60 },
  ]
  expect(dataPath([from, to])[1]).toEqual({ kind: "cubic", c1: { x: 10, y: 20 }, c2: { x: 20, y: 40 }, to })
})

it("keeps points on one line on that line, whatever rounding does", () => {
  const years = [100, 103.1, 106.2, 109.3, 112.4, 115.5, 118.6].map((y, at) => ({ x: 2018 + at, y }))
  const pixels = [1200, 1109.3, 1018.6, 927.9, 837.2, 746.5].map((y, at) => ({ x: 200 + at * 240, y }))
  for (const points of [years, pixels])
    dataPath(points).forEach((segment, at) => {
      if (segment.kind !== "cubic") return
      const [from, to] = [points[at - 1]!, points[at]!]
      for (const { x, y } of [segment.c1, segment.c2]) {
        expect(x).toBeGreaterThan(from.x)
        expect(x).toBeLessThan(to.x)
        expect(y).toBeCloseTo(from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x), 6)
      }
    })
})
