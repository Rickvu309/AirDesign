import { BlockPropertyError } from "../../tree/index.js"
import { describe, expect, it } from "vitest"
import { meshBudget, trianglesOf } from "./studio-geometry.js"

type P = readonly [number, number, number]
type Shape = Readonly<Record<string, unknown>>

const build = (shape: Shape) => trianglesOf(shape, meshBudget.triangles)

function corners(shape: Shape): P[] {
  const data = build(shape)
  const out: P[] = []
  for (let at = 0; at < data.length; at += meshBudget.vertex) out.push([data[at]!, data[at + 1]!, data[at + 2]!])
  return out
}

function openEdges(shape: Shape) {
  const data = build(shape)
  const key = (at: number) => [data[at]!, data[at + 1]!, data[at + 2]!].map((v) => v.toFixed(6)).join(",")
  const edges = new Map<string, number>()
  for (let at = 0; at < data.length; at += meshBudget.triangle) {
    const ids = [key(at), key(at + meshBudget.vertex), key(at + 2 * meshBudget.vertex)]
    for (let i = 0; i < 3; i++) {
      const from = ids[i]!,
        to = ids[(i + 1) % 3]!
      if (from === to) continue
      const edge = from < to ? `${from}|${to}` : `${to}|${from}`
      edges.set(edge, (edges.get(edge) ?? 0) + (from < to ? 1 : -1))
    }
  }
  return [...edges.values()].filter((v) => v !== 0).length
}

function heightNear(points: readonly P[], x: number, y: number) {
  const top = points.filter((p) => Math.hypot(p[0] - x, p[1] - y) < 0.6)
  return Math.max(...top.map((p) => p[2]))
}

const refusal = (shape: Shape) => {
  try {
    build(shape)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "drawn"
}

const valley = {
  kind: "terrain",
  size: [40, 20],
  heights: [
    [8, 4, 1, 4, 8],
    [8, 4, 0, 4, 8],
    [9, 5, 1, 5, 9],
  ],
  base: -6,
}

describe("terrain", () => {
  it("draws a closed block from a small height grid, through every given height, down to its base", () => {
    const points = corners(valley)
    expect(openEdges(valley)).toBe(0)
    expect(Math.min(...points.map((p) => p[2]))).toBeCloseTo(-6, 6)
    expect(Math.min(...points.map((p) => p[0]))).toBeCloseTo(-20, 6)
    expect(Math.max(...points.map((p) => p[1]))).toBeCloseTo(10, 6)
    expect(heightNear(points, 0, 0)).toBeCloseTo(0, 1)
    expect(heightNear(points, -20, 0)).toBeCloseTo(8, 1)
    expect(heightNear(points, 20, 10)).toBeCloseTo(9, 1)
  })

  it("draws the surface smooth between grid points, finer than the grid it was given", () => {
    const top = corners(valley).filter((p) => p[2] > -6 + 1e-6 && Math.abs(p[0]) < 19.9 && Math.abs(p[1]) < 9.9)
    const across = new Set(top.map((p) => p[0].toFixed(3)))
    expect(across.size).toBeGreaterThan(20)
    const between = heightNear(top, 5, 0)
    expect(between).toBeGreaterThan(0)
    expect(between).toBeLessThan(4)
  })

  it("sits below its lowest height by default", () => {
    const points = corners({ kind: "terrain", size: [10, 10], heights: valley.heights })
    expect(Math.min(...points.map((p) => p[2]))).toBeLessThan(0)
    expect(openEdges({ kind: "terrain", size: [10, 10], heights: valley.heights })).toBe(0)
  })

  it("refuses a grid it cannot draw, naming the field and the fix", () => {
    expect(
      refusal({
        ...valley,
        heights: [
          [1, 2, 3],
          [1, 2],
        ],
      }),
    ).toMatch(/row 2 has 2 heights, row 1 has 3/)
    expect(refusal({ ...valley, heights: [[1, 2, 3]] })).toMatch(/heights as a list of 2 to 65 rows/)
    expect(refusal({ ...valley, heights: Array.from({ length: 3 }, () => Array(66).fill(0)) })).toMatch(
      /2 to 65 heights/,
    )
    expect(
      refusal({
        ...valley,
        heights: [
          [0, "a"],
          [0, 0],
        ],
      }),
    ).toMatch(/row 1 height 2/)
    expect(refusal({ ...valley, base: 0.5 })).toMatch(/base 0.5 sits above the lowest height 0: lower base/)
    expect(refusal({ ...valley, size: [40] })).toMatch(/size as \[width, depth\]/)
    expect(refusal({ ...valley, smooth: true })).toMatch(/a terrain takes size, heights, base, not smooth/)
  })

  it("stores a 33 by 33 landform in a few kilobytes", () => {
    const heights = Array.from({ length: 33 }, (_, j) =>
      Array.from({ length: 33 }, (_, i) => Math.round(10 * Math.sin(i / 5) * Math.cos(j / 7)) / 10),
    )
    const shape = { kind: "terrain", size: [80, 60], heights }
    expect(JSON.stringify(shape).length).toBeLessThan(6_000)
    expect(openEdges(shape)).toBe(0)
  })
})
