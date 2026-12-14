import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { type Vertex, triangulate } from "./mesh.js"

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
  triangles.reduce((sum, [a, b, c]) => sum + dotOf(a.p, crossOf(b.p, c.p)) / 6, 0)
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

function expectClosed(triangles: readonly Triangle[]) {
  expect(triangles.length).toBeGreaterThan(0)
  for (const [a, b, c] of triangles) {
    for (const v of [a, b, c]) expect(sizeOf(v.n)).toBeCloseTo(1, 6)
    const facing = crossOf(minus(b.p, a.p), minus(c.p, a.p))
    if (sizeOf(facing) < 1e-9) continue
    const shared: Point = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]]
    expect(dotOf(facing, shared)).toBeGreaterThan(0)
  }
  expect(openEdges(triangles)).toBe(0)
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

const cube = {
  kind: "mesh",
  vertices: [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ],
  faces: [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ],
}

const cubeEdges = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
]

const octahedron = {
  kind: "mesh",
  vertices: [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ],
  faces: [
    [0, 2, 4],
    [2, 1, 4],
    [1, 3, 4],
    [3, 0, 4],
    [2, 0, 5],
    [1, 2, 5],
    [3, 1, 5],
    [0, 3, 5],
  ],
}

describe("smooth surfaces", () => {
  it("subdivides a quad cube three times into a closed rounded solid", () => {
    const triangles = run({ ...cube, subdivide: 3 })
    expect(triangles).toHaveLength(6 * 4 ** 3 * 2)
    expectClosed(triangles)
    const reach = triangles.flat().map((v) => sizeOf(v.p))
    expect(Math.max(...reach)).toBeLessThan(Math.sqrt(3) * 0.8)
    expect(Math.min(...reach)).toBeGreaterThan(0.5)
    expect(volume(triangles)).toBeLessThan(8 * 0.7)
    for (const v of triangles.flat()) expect(dotOf(v.n, v.p) / sizeOf(v.p)).toBeGreaterThan(0.85)
  })

  it("keeps creased edges sharp and the cube exact with every edge creased", () => {
    const triangles = run({ ...cube, subdivide: 3, creases: cubeEdges })
    expectClosed(triangles)
    expect(volume(triangles)).toBeCloseTo(8, 9)
    for (const v of triangles.flat()) expect(Math.max(...v.n.map(Math.abs))).toBeCloseTo(1, 9)
  })

  it("rounds a cube into a soft column when only its vertical edges stay smooth", () => {
    const rims = cubeEdges.slice(0, 8)
    const triangles = run({ ...cube, subdivide: 3, creases: rims })
    expectClosed(triangles)
    const top = triangles.filter((tri) => tri.every((v) => v.p[2] > 1 - 1e-9)).flat()
    expect(top.length).toBeGreaterThan(0)
    for (const v of top) expect(v.n[2]).toBeCloseTo(1, 9)
    const side = triangles.flat().find((v) => Math.abs(v.p[2]) < 1e-9 && v.p[0] > 0.5 && v.p[1] > 0.5)!
    expect(side.n[0]).toBeGreaterThan(0.3)
    expect(side.n[1]).toBeGreaterThan(0.3)
  })

  it("subdivides a triangle mesh by Loop's rule toward a sphere", () => {
    const triangles = run({ ...octahedron, subdivide: 3 })
    expect(triangles).toHaveLength(8 * 4 ** 3)
    expectClosed(triangles)
    const reach = triangles.flat().map((v) => sizeOf(v.p))
    expect(Math.max(...reach) - Math.min(...reach)).toBeLessThan(0.12)
  })

  it("shades a mesh flat at smooth 0 and fully smooth at 180", () => {
    const flat = run({ ...cube, subdivide: 1, smooth: 0 })
    for (const [a, b, c] of flat) expect(new Set([a.n, b.n, c.n].map(key)).size).toBe(1)
    const soft = run({ ...cube, smooth: 180 })
    expectClosed(soft)
    for (const v of soft.flat()) expect(dotOf(v.n, v.p) / sizeOf(v.p)).toBeCloseTo(1, 9)
  })

  it("draws quads without subdividing them", () => {
    const triangles = run(cube)
    expect(triangles).toHaveLength(12)
    expectClosed(triangles)
    expect(volume(triangles)).toBeCloseTo(8, 9)
  })

  it("refuses subdivision past the triangle budget and bad creases with a fix", () => {
    const strip = {
      kind: "mesh",
      vertices: Array.from({ length: 2002 }, (_, at) => [Math.floor(at / 2), at % 2, 0]),
      faces: Array.from({ length: 1000 }, (_, at) => [2 * at, 2 * at + 2, 2 * at + 3, 2 * at + 1]),
    }
    expect(refusal({ ...strip, subdivide: 4 })).toMatch(
      /subdivided 4 times makes 512,000 triangles and a part holds up to 120,000: subdivide 2 times or give fewer faces/,
    )
    expect(refusal({ ...cube, subdivide: 5 })).toMatch(/subdivide as a whole number from 1 to 4/)
    expect(refusal({ ...cube, creases: [[0, 6]] })).toMatch(/crease 1 joins vertices 0 and 6, which share no face edge/)
    expect(refusal({ ...cube, smooth: 200 })).toMatch(/smooth as a number from 0 to 180/)
    expect(refusal({ ...cube, subdivide: 1, normals: cube.vertices })).toMatch(/normals cannot go with/)
    expect(refusal({ ...cube, faces: [[0, 1, 2, 3, 4]] })).toMatch(/3 or 4 vertex numbers/)
  })

  it("chamfers a box with flat cut edges and corners", () => {
    const triangles = run({ kind: "box", size: [4, 2, 6], chamfer: 0.5 })
    expectClosed(triangles)
    expect(volume(triangles)).toBeGreaterThan(48 - 6)
    expect(volume(triangles)).toBeLessThan(48 - 4.5)
    for (const [a, b, c] of triangles) expect(new Set([a.n, b.n, c.n].map(key)).size).toBe(1)
    expect(Math.max(...triangles.flat().map((v) => v.p[2]))).toBeCloseTo(3, 9)
    expect(refusal({ kind: "box", size: [4, 2, 6], chamfer: 1.2 })).toMatch(
      /chamfer can be at most half its smallest side/,
    )
    expect(refusal({ kind: "box", size: [4, 2, 6], chamfer: 0.2, bevel: 0.2 })).toMatch(/bevel or chamfer, not both/)
  })

  const plate = [
    [0, 0],
    [10, 0],
    [10, 6],
    [0, 6],
  ]
  const hole = { center: [5, 3], radius: 2, segments: 24 }

  it("rounds an extrude's top and bottom edges and keeps its hole walls", () => {
    const plain = run({ kind: "extrude", outline: plate, holes: [hole], height: 2, bevel: 0 })
    const rounded = run({ kind: "extrude", outline: plate, holes: [hole], height: 2, bevel: 0.4 })
    expectClosed(rounded)
    expect(volume(rounded)).toBeLessThan(volume(plain))
    expect(volume(rounded)).toBeGreaterThan(volume(plain) * 0.9)
    const wall = rounded.flat().filter((v) => Math.abs(Math.hypot(v.p[0] - 5, v.p[1] - 3) - 2) < 1e-6)
    expect(Math.max(...wall.map((v) => v.p[2])) - Math.min(...wall.map((v) => v.p[2]))).toBeCloseTo(2 - 0.8, 6)
    for (const v of wall) expect(dotOf(v.n, [v.p[0] - 5, v.p[1] - 3, 0])).toBeLessThan(0)
    const lip = rounded.flat().filter((v) => v.n[2] > 0.3 && v.n[2] < 0.95)
    expect(lip.length).toBeGreaterThan(0)
    expect(Math.max(...rounded.flat().map((v) => v.p[2]))).toBeCloseTo(1, 9)
    expect(Math.max(...rounded.flat().map((v) => v.p[0]))).toBeCloseTo(10, 9)
  })

  it("chamfers an extrude with flat cuts around its outline and holes", () => {
    const cut = run({ kind: "extrude", outline: plate, holes: [hole], height: 2, chamfer: 0.3 })
    expectClosed(cut)
    const slope = cut.flat().filter((v) => Math.abs(Math.abs(v.n[2]) - Math.SQRT1_2) < 1e-6)
    expect(slope.length).toBeGreaterThan(0)
  })

  it("refuses an extrude bevel wider than half its thinnest wall with the most it takes", () => {
    const thin = [
      [0, 0],
      [10, 0],
      [10, 4],
      [0, 4],
    ]
    const bore = { center: [5, 2], radius: 1, segments: 32 }
    expect(refusal({ kind: "extrude", outline: thin, holes: [bore], height: 4, bevel: 0.6 })).toMatch(
      /an extrude's bevel of 0.6 closes its thinnest wall: use a bevel of at most 0.49/,
    )
    expect(refusal({ kind: "extrude", outline: thin, height: 1, bevel: 0.6 })).toMatch(
      /an extrude's bevel can be at most half its height, here 0.5/,
    )
    expect(refusal({ kind: "extrude", outline: thin, height: 1, bevel: 0.2, chamfer: 0.2 })).toMatch(
      /bevel or chamfer, not both/,
    )
  })
})
