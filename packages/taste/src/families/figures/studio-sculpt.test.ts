import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it, vi } from "vitest"
import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { readStudio } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const stride = meshBudget.triangle
const corner = (mesh: Float64Array, at: number) => [mesh[at]!, mesh[at + 1]!, mesh[at + 2]!] as const

function volumeOf(mesh: Float64Array) {
  let sum = 0
  for (let at = 0; at < mesh.length; at += stride) {
    const [ax, ay, az] = corner(mesh, at)
    const [bx, by, bz] = corner(mesh, at + meshBudget.vertex)
    const [cx, cy, cz] = corner(mesh, at + 2 * meshBudget.vertex)
    sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
  }
  return sum / 6
}

function openEdges(mesh: Float64Array) {
  const key = (at: number) => corner(mesh, at).join(",")
  const edges = new Map<string, number>()
  for (let at = 0; at < mesh.length; at += stride) {
    const ids = [key(at), key(at + meshBudget.vertex), key(at + 2 * meshBudget.vertex)]
    for (let i = 0; i < 3; i++) {
      const from = ids[i]!,
        to = ids[(i + 1) % 3]!
      const forward = from + ">" + to
      edges.set(forward, (edges.get(forward) ?? 0) + 1)
    }
  }
  let open = 0
  for (const [edge, count] of edges) {
    const [from, to] = edge.split(">")
    if (count !== 1 || edges.get(to + ">" + from) !== 1) open++
  }
  return open
}

function inwardNormals(mesh: Float64Array) {
  let wrong = 0
  for (let at = 0; at < mesh.length; at += stride) {
    const [ax, ay, az] = corner(mesh, at)
    const [bx, by, bz] = corner(mesh, at + meshBudget.vertex)
    const [cx, cy, cz] = corner(mesh, at + 2 * meshBudget.vertex)
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az,
      vx = cx - ax,
      vy = cy - ay,
      vz = cz - az
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    for (let v = 0; v < 3; v++) {
      const n = at + v * meshBudget.vertex
      if (nx * mesh[n + meshBudget.nx]! + ny * mesh[n + meshBudget.ny]! + nz * mesh[n + meshBudget.nz]! <= 0) wrong++
    }
  }
  return wrong
}

const ball = (at: readonly number[], radius: number, extra: object = {}) => ({ kind: "sphere", at, radius, ...extra })
const sculpt = (primitives: readonly object[], extra: object = {}) => ({ kind: "sculpt", primitives, ...extra })

describe("sculpting an organic shape", () => {
  it("meshes a sphere closed, facing out, with its true volume", () => {
    const mesh = trianglesOf(sculpt([ball([0, 0, 0], 10)]), meshBudget.triangles)
    expect(mesh.length).toBeGreaterThan(0)
    expect(openEdges(mesh)).toBe(0)
    expect(inwardNormals(mesh)).toBe(0)
    expect(volumeOf(mesh) / ((4 / 3) * Math.PI * 1000)).toBeCloseTo(1, 1)
  })

  it("fills the neck between two balls by the blend and carves by subtract", () => {
    const pair = [ball([-6, 0, 0], 5), ball([6, 0, 0], 5)]
    const hard = volumeOf(trianglesOf(sculpt(pair), meshBudget.triangles))
    const soft = volumeOf(trianglesOf(sculpt(pair, { blend: 6 }), meshBudget.triangles))
    const bitten = trianglesOf(
      sculpt([...pair, ball([6, 0, 5], 4, { subtract: true })], { blend: 6 }),
      meshBudget.triangles,
    )
    expect(soft).toBeGreaterThan(hard * 1.05)
    expect(volumeOf(bitten)).toBeLessThan(soft * 0.95)
    expect(openEdges(bitten)).toBe(0)
  })

  it("keeps every primitive kind closed when blended into one body", () => {
    const body = sculpt(
      [
        { kind: "ellipsoid", at: [0, 0, 0], radii: [12, 8, 6], rotate: [0, 0, 30] },
        {
          kind: "capsule",
          points: [
            [0, 0, 0],
            [16, 4, 6],
            [22, 10, 4],
          ],
          radius: [4, 2.5, 1.5],
        },
        { kind: "box", at: [-10, 0, -4], size: [10, 12, 6], round: 2 },
        { kind: "torus", at: [0, 0, 6], radius: 5, tube: 1.5 },
        {
          kind: "capsule",
          points: [
            [0, -12, 0],
            [0, 12, 0],
          ],
          radius: 1.5,
          subtract: true,
        },
      ],
      { blend: 3, resolution: 64 },
    )
    const mesh = trianglesOf(body, meshBudget.triangles)
    expect(openEdges(mesh)).toBe(0)
    expect(inwardNormals(mesh)).toBe(0)
  })

  it("draws the same bytes for the same scene in a fresh process", async () => {
    const shape = sculpt([ball([0, 0, 0], 4), ball([5, 0, 0], 3)], { blend: 2, resolution: 40 })
    const first = trianglesOf(shape, meshBudget.triangles)
    vi.resetModules()
    const fresh = await import("./studio-geometry.js")
    const again = fresh.trianglesOf(structuredClone(shape), meshBudget.triangles)
    expect(again).not.toBe(first)
    expect(Buffer.from(again.buffer).equals(Buffer.from(first.buffer))).toBe(true)
    const studio = { materials: [{ name: "Skin", color: testTheme.colors.accent1 }] }
    const picture = rasterize(readStudio({ studio, parts: [{ name: "Pear", material: "Skin", shape }] }), "drag")
    expect(picture.bitmap.pixels.some((value, at) => at % 4 === 3 && value === 255)).toBe(true)
  })

  it("refuses a feature thinner than the grid with the resolution that keeps it", () => {
    const thin = sculpt([
      ball([0, 0, 0], 40),
      {
        kind: "capsule",
        points: [
          [0, 0, 0],
          [60, 0, 0],
        ],
        radius: 0.3,
      },
    ])
    expect(() => trianglesOf(thin, meshBudget.triangles)).toThrow(/primitive 2 .*0\.6 thick.*resolution/)
    expect(() => trianglesOf(sculpt([ball([0, 0, 0], 4)], { resolution: 500 }), meshBudget.triangles)).toThrow(
      /resolution as a whole number from 16 to 96/,
    )
    expect(() => trianglesOf(sculpt([ball([0, 0, 0], 4, { subtract: true })]), meshBudget.triangles)).toThrow(
      /first primitive adds/,
    )
    expect(() => trianglesOf(sculpt([{ kind: "cone", at: [0, 0, 0] }]), meshBudget.triangles)).toThrow(
      /sphere, ellipsoid, capsule, box, torus/,
    )
  })

  it("names the part when a sculpt passes the scene's triangle budget", () => {
    const studio = { materials: [{ name: "Skin", color: testTheme.colors.accent1 }] }
    const big = sculpt([ball([0, 0, 0], 10)], { resolution: 96 })
    const parts = [{ name: "Cell", material: "Skin", shape: big, repeat: { count: 4, step: [30, 0, 0] } }]
    expect(() => readStudio({ studio, parts })).toThrow(/Cell.*120,000.*resolution/)
  })

  it("keeps a cluster closed even where several soft joints overlap", () => {
    const cluster = sculpt([ball([-1, 0, 0], 10), ball([1, 0, 0], 10), ball([0, 1, 0], 10)], {
      blend: 12,
      resolution: 64,
    })
    const mesh = trianglesOf(cluster, meshBudget.triangles)
    expect(openEdges(mesh)).toBe(0)
    expect(inwardNormals(mesh)).toBe(0)
  })

  it("blends a whole capsule equally in either direction", () => {
    const path = [
      [-18, 0, 0],
      [-8, 0, 0],
      [8, 0, 0],
    ]
    const joined = (points: number[][]) =>
      trianglesOf(
        sculpt([ball([5, 5, 0], 5), { kind: "capsule", points, radius: 2 }], { blend: 5 }),
        meshBudget.triangles,
      )
    expect(volumeOf(joined(path))).toBeCloseTo(volumeOf(joined(path.toReversed())), 3)
  })

  it("refuses a torus hole narrower than the grid", () => {
    const ring = { kind: "torus", at: [0, 0, 0], radius: 10, tube: 9.9 }
    expect(() => trianglesOf(sculpt([ring]), meshBudget.triangles)).toThrow(/hole.*tube/)
  })

  it("names the fix when a subtraction leaves nothing to draw", () => {
    const erased = sculpt([ball([0, 0, 0], 3), ball([0, 0, 0], 4, { subtract: true })])
    expect(() => trianglesOf(erased, meshBudget.triangles)).toThrow(/subtract/)
  })
})
