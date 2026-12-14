import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { type Vertex, triangulate } from "./mesh.js"
import { meshBudget, trianglesOf } from "./studio-geometry.js"

type Triangle = readonly [Vertex, Vertex, Vertex]

const run = (raw: unknown): readonly Triangle[] => {
  const out: Triangle[] = []
  triangulate(raw, (a, b, c) => out.push([a, b, c]))
  return out
}

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const crossOf = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dotOf = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sizeOf = (a: Point) => Math.hypot(...a)

const volume = (triangles: readonly Triangle[]) =>
  triangles.reduce((sum, [a, b, c]) => sum + dotOf(a.p, crossOf(minus(b.p, a.p), minus(c.p, a.p))) / 6, 0)

const key = (p: Point) => p.map((value) => (Math.round(value * 1e5) / 1e5 || 0).toFixed(5)).join(",")

function openEdges(triangles: readonly Triangle[]) {
  const edges = new Map<string, number>()
  for (const tri of triangles) {
    const keys = tri.map((v) => key(v.p))
    if (new Set(keys).size < 3) continue
    for (let at = 0; at < 3; at++) {
      const from = keys[at]!
      const to = keys[(at + 1) % 3]!
      const back = `${to}>${from}`
      if (edges.has(back)) {
        const left = edges.get(back)! - 1
        if (left === 0) edges.delete(back)
        else edges.set(back, left)
      } else edges.set(`${from}>${to}`, (edges.get(`${from}>${to}`) ?? 0) + 1)
    }
  }
  return [...edges.values()].reduce((sum, count) => sum + count, 0)
}

const tilted = (triangles: readonly Triangle[]) =>
  triangles.flat().filter((v) => v.n.filter((part) => Math.abs(part) > 0.15).length >= 2)

function cornerGap(triangles: readonly Triangle[], corner: Point) {
  return Math.min(...triangles.flat().map((v) => sizeOf(minus(v.p, corner))))
}

const countOf = (shape: unknown, room: number) => trianglesOf(shape, room).length / meshBudget.triangle

function meshOf(shape: unknown): Triangle[] {
  const flat = trianglesOf(shape, meshBudget.triangles)
  const out: Triangle[] = []
  for (let at = 0; at < flat.length; at += meshBudget.triangle) {
    const read = (start: number): Vertex => ({
      p: [flat[start]!, flat[start + 1]!, flat[start + 2]!],
      n: [flat[start + 3]!, flat[start + 4]!, flat[start + 5]!],
    })
    out.push([read(at), read(at + meshBudget.vertex), read(at + meshBudget.vertex * 2)])
  }
  return out
}

const refusal = (raw: unknown) => {
  try {
    run(raw)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "drawn"
}

const rectangle = [
  [0, 0],
  [0, 5],
  [10, 5],
  [10, 0],
] as const

describe("a default edge bevel", () => {
  it("rounds an omitted box, keeps its faces on the original planes, and leaves bevel 0 sharp", () => {
    const size = [4, 2, 6] as const
    const rounded = run({ kind: "box", size: [...size] })
    const sharp = run({ kind: "box", size: [...size], bevel: 0 })
    expect(openEdges(rounded)).toBe(0)
    expect(rounded.length).toBeGreaterThan(12)
    expect(volume(rounded)).toBeLessThan(volume(sharp))
    expect(volume(sharp)).toBeCloseTo(48, 6)
    expect(sharp).toHaveLength(12)
    expect(tilted(rounded).length).toBeGreaterThan(0)
    expect(tilted(sharp)).toHaveLength(0)
    expect(Math.max(...rounded.flat().map((v) => v.p[2]))).toBeCloseTo(3, 6)
    expect(run({ kind: "box", size: [...size], chamfer: 0 })).toHaveLength(12)
  })

  it("gives a large body a wider corner than a small one, and keeps a thin plate crisp", () => {
    const gap = (side: number) =>
      cornerGap(run({ kind: "box", size: [side, side, side] }), [side / 2, side / 2, side / 2])
    expect(gap(40)).toBeGreaterThan(gap(4))
    expect(gap(4)).toBeGreaterThan(0)
    const plate = run({ kind: "box", size: [150, 150, 0.6] })
    const plateGap = cornerGap(plate, [75, 75, 0.3])
    expect(plateGap).toBeGreaterThan(0)
    expect(plateGap).toBeLessThan(0.6 * 0.2)
    expect(run({ kind: "box", size: [20, 20, 0.1] })).toHaveLength(12)
  })

  it("catches a highlight on a cylinder rim and on a lathe corner", () => {
    const drum = run({ kind: "cylinder", radius: 5, height: 4 })
    const knife = run({ kind: "cylinder", radius: 5, height: 4, bevel: 0 })
    expect(openEdges(drum)).toBe(0)
    expect(volume(drum)).toBeLessThan(volume(knife))
    expect(drum.flat().some((v) => v.n[2] > 0.2 && v.n[2] < 0.95 && Math.hypot(v.n[0], v.n[1]) > 0.2)).toBe(true)
    for (const v of knife.flat()) expect(Math.abs(v.n[2]) < 0.01 || Math.abs(v.n[2]) > 0.99).toBe(true)
    const turned = run({ kind: "lathe", profile: rectangle, segments: 32 })
    const hard = run({ kind: "lathe", profile: rectangle, segments: 32, bevel: 0 })
    expect(openEdges(turned)).toBe(0)
    expect(volume(turned)).toBeLessThan(volume(hard))
    expect(tilted(turned).length).toBeGreaterThan(0)
    const rim = hard.flat().filter((v) => Math.abs(Math.hypot(v.p[0], v.p[1]) - 5) < 1e-6)
    expect(new Set(rim.map((v) => Math.abs(v.n[2]).toFixed(5)))).toEqual(new Set(["0.00000", "1.00000"]))
  })

  it("keeps an explicit lathe bevel and names the largest radius that fits", () => {
    const turned = run({ kind: "lathe", profile: rectangle, segments: 32, bevel: 0.4 })
    const hard = run({ kind: "lathe", profile: rectangle, segments: 32, bevel: 0 })
    expect(openEdges(turned)).toBe(0)
    expect(volume(turned)).toBeLessThan(volume(hard))
    expect(refusal({ kind: "lathe", profile: rectangle, bevel: 5 })).toMatch(/at most/)
  })

  it("rounds the parts of a boolean and keeps an explicit knife edge sharp", () => {
    const block = { kind: "box", size: [10, 10, 10] }
    const joined = meshOf({ kind: "boolean", op: "union", shapes: [block, { ...block, at: [5, 0, 0] }] })
    expect(openEdges(joined)).toBe(0)
    expect(tilted(joined).length).toBeGreaterThan(0)
    const knife = meshOf({
      kind: "boolean",
      op: "union",
      shapes: [
        { ...block, bevel: 0 },
        { ...block, at: [5, 0, 0], bevel: 0 },
      ],
    })
    expect(tilted(knife)).toHaveLength(0)
    expect(volume(knife)).toBeCloseTo(1500, 3)
    expect(volume(joined)).toBeLessThan(volume(knife))
  })

  it("drops the bevel when the triangle room cannot hold it", () => {
    const box = { kind: "box", size: [4, 2, 6] }
    expect(countOf(box, 20)).toBe(12)
    expect(countOf(box, meshBudget.triangles)).toBeGreaterThan(12)
    const drum = { kind: "cylinder", radius: 5, height: 4, segments: 48 }
    expect(countOf(drum, 320)).toBeLessThanOrEqual(320)
    expect(countOf(drum, meshBudget.triangles)).toBeGreaterThan(320)
    const plate = {
      kind: "extrude",
      outline: [
        [0, 0],
        [8, 0],
        [8, 5],
        [0, 5],
      ],
      height: 2,
    }
    expect(countOf(plate, 24)).toBeLessThanOrEqual(24)
    const cup = {
      kind: "lathe",
      profile: [
        [0, 0],
        [0, 4],
        [8, 4],
      ],
      wall: 0.5,
      segments: 24,
    }
    const room = 400
    expect(countOf(cup, room)).toBeLessThanOrEqual(room)
  })
})
