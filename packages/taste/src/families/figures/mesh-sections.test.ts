import { describe, expect, it } from "vitest"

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
      const left = edges.get(back)
      if (left !== undefined) {
        if (left === 1) edges.delete(back)
        else edges.set(back, left - 1)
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
    const shared: Point = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]]
    expect(dotOf(facing, shared)).toBeGreaterThan(0)
  }
  expect(openEdges(triangles)).toBe(0)
  expect(Math.abs(volume(triangles) - expected) / expected).toBeLessThan(tolerance)
}

const shapes = [
  { name: "cylinder", raw: { kind: "cylinder", radius: 2, height: 3, bevel: 0 }, full: Math.PI * 4 * 3 },
  {
    name: "bored bevelled cylinder",
    raw: { kind: "cylinder", radius: 2, height: 3, bore: 1, bevel: 0.2 },
    full: Math.PI * 3 * 3 - 0.2 ** 2 * (4 - Math.PI) * 2 * Math.PI * 1.5,
  },
  { name: "sphere", raw: { kind: "sphere", radius: 2 }, full: (4 / 3) * Math.PI * 8 },
  { name: "torus", raw: { kind: "torus", radius: 3, tube: 1 }, full: 2 * Math.PI ** 2 * 3 },
  {
    name: "lathe touching the axis twice",
    raw: {
      kind: "lathe",
      profile: [
        [0, 2],
        [3, 2],
        [3, 0],
        [2, 0],
        [1.5, 1],
        [1, 0],
        [0, 0],
      ],
      bevel: 0,
    },
    full: (35 * Math.PI) / 3,
  },
]

describe("closed section views", () => {
  for (const { name, raw, full } of shapes) {
    for (const sweep of [1, 45, 90, 180, 270, 359.5])
      it(`cuts a ${name} to ${String(sweep)} degrees as a closed solid`, () => {
        expectClosed(run({ ...raw, segments: 128, sweep }), (full * sweep) / 360, 0.03)
      })

    it(`keeps a full ${name} uncapped at 360 degrees`, () => {
      const plain = run({ ...raw, segments: 64 })
      expect(run({ ...raw, segments: 64, sweep: 360 })).toEqual(plain)
    })
  }

  it("accepts a repeated closing point on turned and extruded profiles", () => {
    const open = [
      [0, 1],
      [0, 2],
      [4, 3],
      [4, 2],
    ]
    const closed = [...open, open[0]]
    const cone = { kind: "lathe", sweep: 270, segments: 16, bevel: 0 }
    expect(run({ ...cone, profile: closed })).toEqual(run({ ...cone, profile: open }))
    const plate = { kind: "extrude", height: 1, bevel: 0 }
    expect(run({ ...plate, outline: closed })).toEqual(run({ ...plate, outline: open }))
    expect(() => run({ ...cone, profile: [...closed, open[0]] })).toThrow()
  })

  it("starts at +x and turns counter-clockwise about z", () => {
    const triangles = run({ kind: "cylinder", radius: 1, height: 1, sweep: 90, bevel: 0 })
    for (const [a, b, c] of triangles)
      for (const { p } of [a, b, c]) {
        expect(p[0]).toBeGreaterThanOrEqual(-1e-9)
        expect(p[1]).toBeGreaterThanOrEqual(-1e-9)
      }
    const capNormals = triangles.flatMap((tri) => tri.map((v) => key(v.n))).filter((n) => n.endsWith(",0.00000"))
    expect(capNormals).toContain(key([0, -1, 0]))
    expect(capNormals).toContain(key([-1, 0, 0]))
  })
})

describe("helix", () => {
  it("refuses adjacent turns closer than the wire diameter", () => {
    expect(() => run({ kind: "helix", radius: 5, tube: 1, height: 4, turns: 3 })).toThrow(/wire diameter/)
  })
  const coilVolume = (radius: number, tube: number, height: number, turns: number) =>
    8 * tube ** 2 * Math.sin(Math.PI / 8) * Math.hypot(2 * Math.PI * radius * turns, height)

  for (const [turns, segments, tolerance] of [
    [1, 8, 0.12],
    [2.5, 32, 0.015],
    [6, 64, 0.005],
    [0.25, 128, 0.005],
  ] as const)
    it(`winds ${String(turns)} turns at ${String(segments)} steps a turn as a closed tube`, () => {
      const triangles = run({ kind: "helix", radius: 2, tube: 0.2, height: 4 * turns, turns, segments })
      expectClosed(triangles, coilVolume(2, 0.2, 4 * turns, turns), tolerance)
    })

  it("centres the coil on z with height as the centreline rise", () => {
    const triangles = run({ kind: "helix", radius: 2, tube: 0.1, height: 6, turns: 3 })
    const zs = triangles.flatMap((tri) => tri.map((v) => v.p[2]))
    expect(Math.min(...zs) + Math.max(...zs)).toBeCloseTo(0, 6)
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(6)
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(6.2)
    const reach = Math.max(...triangles.flatMap((tri) => tri.map((v) => Math.hypot(v.p[0], v.p[1]))))
    expect(reach).toBeLessThanOrEqual(2.1 + 1e-6)
    expect(reach).toBeGreaterThan(2.05)
  })

  it("stays bounded at the most turns and steps", () => {
    let count = 0
    triangulate({ kind: "helix", radius: 50, tube: 1, height: 640, turns: 64, segments: 128 }, () => count++)
    expect(count).toBeLessThanOrEqual(64 * 128 * 16 * 2 + 16 * 2)
  })
})
