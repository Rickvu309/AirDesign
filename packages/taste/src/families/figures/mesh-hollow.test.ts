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

function expectClosed(triangles: readonly Triangle[], expected: number, tolerance: number) {
  expect(triangles.length).toBeGreaterThan(0)
  for (const [a, b, c] of triangles) {
    for (const v of [a, b, c]) expect(sizeOf(v.n)).toBeCloseTo(1, 6)
    const facing = crossOf(minus(b.p, a.p), minus(c.p, a.p))
    if (sizeOf(facing) < 1e-9) continue
    expect(
      dotOf(facing, [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]]),
    ).toBeGreaterThan(0)
  }
  expect(openEdges(triangles)).toBe(0)
  expect(Math.abs(volume(triangles) - expected) / expected).toBeLessThan(tolerance)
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

const polygon = (segments: number) => (segments / 2) * Math.sin((2 * Math.PI) / segments)

describe("a tube with a wall", () => {
  const pipe = {
    kind: "tube",
    points: [
      [0, 0, 0],
      [0, 0, 10],
    ],
    radius: 1,
    wall: 0.25,
    segments: 32,
  }

  it("is an open pipe: closed solid, outer and inner skins, the volume of the wall", () => {
    const triangles = run(pipe)
    expectClosed(triangles, 10 * polygon(32) * (1 - 0.75 ** 2), 1e-9)
    const reach = triangles.flat().map((v) => Math.hypot(v.p[0], v.p[1]))
    expect(Math.min(...reach)).toBeCloseTo(0.75 * Math.cos(Math.PI / 32), 1)
    const inner = triangles.flat().filter((v) => Math.abs(Math.hypot(v.p[0], v.p[1]) - 0.75) < 1e-9 && v.n[2] === 0)
    expect(inner.length).toBeGreaterThan(0)
    for (const v of inner) expect(dotOf(v.n, [v.p[0], v.p[1], 0])).toBeLessThan(0)
  })

  it("stays closed and sound along a bent spout", () => {
    const spout = run({
      kind: "tube",
      points: [
        [0, 0, 0],
        [3, 0, 2],
        [5, 0, 5],
        [7, 0, 6],
      ],
      radius: 0.6,
      wall: 0.12,
    })
    expect(openEdges(spout)).toBe(0)
    expect(volume(spout)).toBeGreaterThan(0)
    const solid = volume(
      run({
        kind: "tube",
        points: [
          [0, 0, 0],
          [3, 0, 2],
          [5, 0, 5],
          [7, 0, 6],
        ],
        radius: 0.6,
      }),
    )
    expect(volume(spout) / solid).toBeCloseTo(1 - 0.8 ** 2, 2)
  })

  it("refuses a wall as thick as the radius with the largest wall that fits", () => {
    expect(refusal({ ...pipe, wall: 1 })).toBe(
      "figure: a tube's wall must be thinner than its radius: give a wall of at most 0.99",
    )
    expect(refusal({ ...pipe, wall: 0.99 })).toBe("drawn")
  })

  it("keeps both skins closed by naming a radius that clears the bend", () => {
    const tight = {
      kind: "tube",
      points: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
      ],
      radius: 1.5,
      wall: 0.05,
      smooth: false,
    }
    expect(refusal({ ...tight, wall: 0.51 })).toMatch(/radius/)
    expect(refusal(tight)).toBe(
      "figure: this tube bends too tightly for its outer radius: give a radius of at most 0.99 or widen the bend",
    )
    const bent = run({ ...tight, radius: 0.99 })
    expect(openEdges(bent)).toBe(0)
    expect(volume(bent)).toBeGreaterThan(0)
    expect(refusal({ ...tight, wall: 1.2 })).toMatch(/radius of at most 0.99 and a wall of 0.01/)
  })

  it("gives a usable wall even for small pipes", () => {
    expect(refusal({ ...pipe, radius: 0.01, wall: 0.01 })).toMatch(/radius above 0.01/)
    expect(refusal({ ...pipe, radius: 0.015, wall: 0.015 })).toMatch(/wall of at most 0.01/)
  })

  it("keeps the solid tube with end caps when no wall is given", () => {
    const solid = run({ ...pipe, wall: undefined })
    expectClosed(solid, 10 * polygon(32), 1e-9)
  })
})

describe("a lathe with a wall", () => {
  it("makes a cup from its outer line: the volume of an open cup and a flat rim", () => {
    const cup = run({
      kind: "lathe",
      profile: [
        [0, 0],
        [0, 4],
        [8, 4],
      ],
      wall: 0.5,
      segments: 128,
      bevel: 0,
    })
    expectClosed(cup, polygon(128) * (16 * 8 - 3.5 ** 2 * 7.5), 1e-6)
    const top = cup.flat().filter((v) => v.p[2] > 8 - 1e-9)
    expect(Math.min(...top.map((v) => Math.hypot(v.p[0], v.p[1])))).toBeCloseTo(3.5, 6)
  })

  it("opens a pipe or funnel at both ends", () => {
    expectClosed(
      run({
        kind: "lathe",
        profile: [
          [0, 2],
          [10, 2],
        ],
        wall: 0.5,
        segments: 128,
        bevel: 0,
      }),
      polygon(128) * (4 - 2.25) * 10,
      1e-6,
    )
    const funnel = run({
      kind: "lathe",
      profile: [
        [0, 0.6],
        [4, 0.6],
        [9, 5],
      ],
      wall: 0.15,
    })
    expect(openEdges(funnel)).toBe(0)
    expect(volume(funnel)).toBeGreaterThan(0)
  })

  it("shows the wall in a half section", () => {
    const vase = run({
      kind: "lathe",
      profile: [
        [0, 0],
        [0, 3],
        [6, 5],
        [12, 2],
        [15, 2.6],
      ],
      wall: 0.3,
      sweep: 180,
    })
    expect(openEdges(vase)).toBe(0)
    expect(volume(vase)).toBeGreaterThan(0)
  })

  it("refuses a wall that closes the neck with the largest wall that fits", () => {
    const vase = {
      kind: "lathe",
      profile: [
        [0, 0],
        [0, 3],
        [6, 3],
        [9, 1],
        [12, 1],
      ],
      wall: 1.5,
      bevel: 0,
    }
    expect(refusal({ ...vase, wall: 1 })).toMatch(/wall of at most 0.99/)
    const note = refusal(vase)
    expect(note).toMatch(/^figure: this lathe has no room for a wall of 1\.5: give a wall of at most \d+\.\d\d$/)
    const most = Number(/at most (\d+\.\d\d)/.exec(note)![1])
    expect(most).toBeLessThan(1)
    expect(refusal({ ...vase, wall: most })).toBe("drawn")
  })

  it("refuses a line that crosses itself before any wall", () => {
    expect(
      refusal({
        kind: "lathe",
        profile: [
          [0, 1],
          [4, 3],
          [4, 1],
          [0, 3],
        ],
        wall: 0.1,
        bevel: 0,
      }),
    ).toMatch(/crosses or doubles back/)
  })
})
