import { describe, expect, it } from "vitest"

import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { readStudio } from "./studio-scene.js"

type P = readonly [number, number, number]
type V = { readonly p: P; readonly n: P }
type Tri = readonly [V, V, V]
type Shape = Readonly<Record<string, unknown>>

const build = (shape: Shape) => trianglesOf(shape, meshBudget.triangles)

function triangles(shape: Shape): readonly Tri[] {
  const data = build(shape)
  const out: Tri[] = []
  for (let at = 0; at < data.length; at += meshBudget.triangle) {
    const v = (k: number): V => {
      const o = at + k * meshBudget.vertex
      return { p: [data[o]!, data[o + 1]!, data[o + 2]!], n: [data[o + 3]!, data[o + 4]!, data[o + 5]!] }
    }
    out.push([v(0), v(1), v(2)])
  }
  return out
}

const minus = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const crossOf = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dotOf = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const key = (p: P) => p.map((v) => (Math.round(v * 1e6) / 1e6 || 0).toFixed(6)).join(",")
const radius = (p: P) => Math.hypot(p[0], p[1])

function expectClosed(tris: readonly Tri[]) {
  const edges = new Map<string, number>()
  let volume = 0
  for (const [a, b, c] of tris) {
    const facing = crossOf(minus(b.p, a.p), minus(c.p, a.p))
    expect(Math.hypot(...facing)).toBeGreaterThan(1e-12)
    for (const v of [a, b, c]) expect(Math.hypot(...v.n)).toBeCloseTo(1, 9)
    expect(
      dotOf(facing, [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]]),
    ).toBeGreaterThan(0)
    volume += dotOf(a.p, crossOf(b.p, c.p)) / 6
    const keys = [a, b, c].map((v) => key(v.p))
    for (let k = 0; k < 3; k++) {
      const from = keys[k]!
      const to = keys[(k + 1) % 3]!
      const back = `${to}>${from}`
      const left = edges.get(back)
      if (left !== undefined) {
        if (left === 1) edges.delete(back)
        else edges.set(back, left - 1)
      } else edges.set(`${from}>${to}`, (edges.get(`${from}>${to}`) ?? 0) + 1)
    }
  }
  expect(edges.size).toBe(0)
  expect(volume).toBeGreaterThan(0)
}

const fan = { kind: "blades", count: 3, hub: 20, tip: 60, chord: 24, pitch: 20, twist: 40, camber: 0, thickness: 0.1 }

function section(shape: Shape, at: number) {
  const points = new Map<string, P>()
  for (const tri of triangles(shape))
    for (const v of tri) {
      const turn = Math.atan2(v.p[1], v.p[0])
      if (Math.abs(radius(v.p) - at) < 1e-6 && Math.abs(turn) < 1) points.set(key(v.p), v.p)
    }
  return [...points.values()].map((p): readonly [number, number] => [p[2], at * Math.atan2(p[1], p[0])])
}

function chordOf(points: readonly (readonly [number, number])[]) {
  let best = { size: 0, angle: 0, a: points[0]!, b: points[0]! }
  for (const a of points)
    for (const b of points) {
      const size = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (size > best.size) best = { size, angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, a, b }
    }
  const angle = ((best.angle % 180) + 180) % 180
  return { ...best, angle: angle > 90 ? angle - 180 : angle }
}

describe("a blade row", () => {
  it("closes every blade with outward unit normals", () => {
    expectClosed(triangles(fan))
    expectClosed(triangles({ ...fan, count: 7, camber: 0.08, sweep: 20, taper: 0.6, shroud: 3 }))
    expectClosed(triangles({ ...fan, pitch: -35, twist: -20, camber: 0.05 }))
  })

  it("runs each blade from the hub to the tip", () => {
    const points = triangles(fan).flatMap((tri) => tri.map((v) => radius(v.p)))
    expect(Math.max(...points)).toBeCloseTo(60, 6)
    expect(Math.min(...points)).toBeLessThan(20)
    expect(Math.min(...points)).toBeGreaterThan(19)
  })

  it("sets the chord at the hub, tapers it and twists it to the tip", () => {
    const root = chordOf(section(fan, 19.2))
    const tip = chordOf(section({ ...fan, taper: 0.5 }, 60))
    expect(tip.size).toBeCloseTo(12, 1)
    expect(Math.abs(tip.angle)).toBeCloseTo(60, 0)
    expect(Math.abs(root.angle)).toBeCloseTo(20, 0)
    expect(root.size).toBeCloseTo(24, 0)
  })

  it("gives the section an airfoil's thickness and camber", () => {
    const thick = (shape: Shape) => {
      const points = section(shape, 60)
      const { a, b, size } = chordOf(points)
      const along: readonly [number, number] = [(b[0] - a[0]) / size, (b[1] - a[1]) / size]
      const off = points.map((p) => (p[0] - a[0]) * -along[1] + (p[1] - a[1]) * along[0])
      return {
        width: (Math.max(...off) - Math.min(...off)) / size,
        middle: (Math.max(...off) + Math.min(...off)) / 2 / size,
      }
    }
    const plain = thick({ ...fan, twist: 0 })
    expect(plain.width).toBeCloseTo(0.1, 2)
    expect(plain.middle).toBeCloseTo(0, 3)
    const bent = thick({ ...fan, twist: 0, camber: 0.08 })
    expect(Math.abs(bent.middle)).toBeGreaterThan(0.04)
  })

  it("shades the surface smoothly and creases only the trailing edge", () => {
    const normals = new Map<string, P[]>()
    for (const tri of triangles({ ...fan, count: 1 }))
      for (const v of tri)
        if (radius(v.p) > 30 && radius(v.p) < 50) normals.set(key(v.p), [...(normals.get(key(v.p)) ?? []), v.n])
    let creased = 0
    for (const list of normals.values()) if (list.some((n) => dotOf(n, list[0]!) < 0.999)) creased++
    expect(normals.size).toBeGreaterThan(50)
    expect(creased / normals.size).toBeLessThan(0.1)
  })

  it("spaces the blades evenly and builds only the arc a cut-away keeps", () => {
    const turns = (shape: Shape) =>
      new Set(
        triangles(shape)
          .flatMap((tri) => tri.map((v) => v.p))
          .filter((p) => Math.abs(radius(p) - 60) < 1e-6)
          .map((p) => Math.floor((((Math.atan2(p[1], p[0]) * 180) / Math.PI + 360 + 18) % 360) / 36)),
      )
    expect(turns({ ...fan, count: 10, pitch: 0, twist: 0, chord: 6 }).size).toBe(10)
    const half = build({ ...fan, count: 10, arc: 180 }).length
    expect(half * 2).toBe(build({ ...fan, count: 10 }).length)
  })

  it("rings the tips with a shroud", () => {
    const points = triangles({ ...fan, shroud: 4 }).flatMap((tri) => tri.map((v) => radius(v.p)))
    expect(Math.max(...points)).toBeCloseTo(64, 1)
  })

  it("draws a fan and a compressor stage inside a studio scene's budget", () => {
    const parts = [
      {
        name: "Fan",
        material: "Ti",
        shape: { kind: "blades", count: 24, hub: 18, tip: 70, chord: 22, pitch: 25, twist: 40, sweep: 15 },
      },
      {
        name: "Stage",
        material: "Ti",
        shape: { kind: "blades", count: 48, hub: 20, tip: 30, chord: 5, pitch: 40, twist: 10, shroud: 1 },
        at: [0, 0, 30],
      },
    ]
    const { faces } = readStudio({ studio: { materials: [{ name: "Ti", finish: "steel" }] }, parts })
    expect(faces.length / meshBudget.triangle).toBeLessThan(meshBudget.triangles / 4)
  })

  it("refuses a row it cannot build and names the fix", () => {
    expect(() => build({ ...fan, tip: 20 })).toThrow(/tip.*more than its hub/)
    expect(() => build({ ...fan, count: 80, thickness: 0.3, pitch: 0 })).toThrow(/touch at the hub: use fewer blades/)
    expect(() => build({ ...fan, pitch: 60, twist: 40 })).toThrow(
      /100 degrees at the tip: keep it within 85 by giving less twist/,
    )
    expect(() => build({ ...fan, count: 30, chord: 10, taper: 3, thickness: 0.3, pitch: 0, twist: 70 })).toThrow(
      /touch at the tip: .*less taper/,
    )
    expect(() => build({ ...fan, hub: 1, tip: 60 })).toThrow(/needs hub above 1.2: give a larger hub/)
    expect(build({ ...fan, hub: 1.2, tip: 60, count: 1, chord: 0.1 }).length).toBeGreaterThan(0)
    expect(() => build({ ...fan, count: 0 })).toThrow(/count as a number from 1 to 200/)
    expect(() => build({ ...fan, count: 2.5 })).toThrow(/count as a whole number/)
    expect(() => build({ ...fan, camber: 0.5 })).toThrow(/camber as a number from 0 to 0.15/)
    expect(() => build({ ...fan, colour: "red" })).toThrow(/blades takes count, hub, .* not colour/)
    expect(() => build({ ...fan, count: 200, segments: 64, twist: 40, thickness: 0.02 })).toThrow(
      /triangles.*fewer blades, fewer segments or an arc/,
    )
  })
})
