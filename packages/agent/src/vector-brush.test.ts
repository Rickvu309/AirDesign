import { pathSegments } from "@airdesign/doom"
import { expect, it } from "vitest"
import { brushLayers } from "./vector-path.js"

type Stroke = { x: number; y: number }[]

async function strokes(marks: unknown[], between: number) {
  const layers = await brushLayers(marks, between)
  if (!layers) return
  const out: Stroke[] = []
  for (const { box, d } of layers)
    for (const s of pathSegments(d, true)) {
      if (s.kind === "close") continue
      const point = { x: box.x + s.to.x * box.w, y: box.y + s.to.y * box.h }
      if (s.kind === "move") out.push([point])
      else out.at(-1)!.push(point)
    }
  return out
}

const span = (stroke: Stroke, axis: "x" | "y") => {
  const values = stroke.map((p) => p[axis])
  return [Math.min(...values), Math.max(...values)]
}

const line = (y: number, n: number, width = 2) => Array.from({ length: n }, (_, i) => [(20 * i) / (n - 1), y, width])

it("blends guides with different point counts by matching arc length", async () => {
  const drawn = await strokes([line(0, 3, 2), line(20, 5, 6)], 1)
  expect(drawn).toHaveLength(3)
  const [first, middle, last] = drawn!
  expect(first).toHaveLength(2 * 3)
  expect(last).toHaveLength(2 * 5)
  expect(middle).toHaveLength(2 * 5)
  expect(span(middle!, "x")[0]).toBeCloseTo(0)
  expect(span(middle!, "x")[1]).toBeCloseTo(20)
  expect(span(middle!, "y")[0]).toBeCloseTo(8)
  expect(span(middle!, "y")[1]).toBeCloseTo(12)
})

it("turns an obviously reversed guide around instead of drawing a bowtie", async () => {
  const drawn = await strokes([line(0, 3), line(20, 3).toReversed()], 1)
  expect(drawn).toHaveLength(3)
  expect(span(drawn![1]!, "x")[0]).toBeCloseTo(0)
  expect(span(drawn![1]!, "x")[1]).toBeCloseTo(20)
  expect(drawn![2]![0]).toMatchObject({ x: expect.closeTo(20), y: expect.closeTo(19) })
})

it("keeps index matching for guides with equal counts in the same direction", async () => {
  const a = [
    [0, 0, 0],
    [2, 0, 4],
    [20, 0, 0],
  ]
  const b = [
    [0, 20, 0],
    [18, 20, 4],
    [20, 20, 0],
  ]
  const middle = (await strokes([a, b], 1))![1]!
  expect(middle).toHaveLength(6)
  expect(middle.some((p) => Math.abs(p.x - 10) < 1e-3 && Math.abs(p.y - 8) < 1e-3)).toBe(true)
})

it("keeps the original guides exact and draws the same strokes every time", async () => {
  const a = line(0, 4, 3)
  const b = line(30, 7, 1)
  const once = await brushLayers([a, b], 3)
  expect(await brushLayers([a, b], 3)).toEqual(once)
  const drawn = (await strokes([a, b], 3))!
  expect(drawn).toHaveLength(5)
  expect(drawn[0]![0]).toMatchObject({ x: expect.closeTo(0), y: expect.closeTo(1.5) })
  expect(drawn[4]).toHaveLength(2 * 7)
})

it("refuses blends that would pass ten thousand points after matching", async () => {
  expect(await brushLayers([line(0, 2), line(20, 40)], 200)).toBeDefined()
  expect(await brushLayers([line(0, 2), line(20, 40)], 260)).toBeUndefined()
})
