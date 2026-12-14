import { describe, expect, it } from "vitest"
import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { readStudio, stride } from "./studio-scene.js"

type Shape = Readonly<Record<string, unknown>>
type P = readonly [number, number, number]

const build = (shape: Shape) => trianglesOf(shape, meshBudget.triangles)

function triangles(shape: Shape): readonly (readonly [P, P, P])[] {
  const data = build(shape)
  const out: [P, P, P][] = []
  for (let at = 0; at < data.length; at += meshBudget.triangle) {
    const v = (k: number): P => [data[at + k * 6]!, data[at + k * 6 + 1]!, data[at + k * 6 + 2]!]
    out.push([v(0), v(1), v(2)])
  }
  return out
}

function capAt(shape: Shape, z: number) {
  return triangles(shape).filter((t) => t.every((p) => Math.abs(p[2] - z) < 1e-9))
}

function inside(point: readonly [number, number], cap: readonly (readonly [P, P, P])[]) {
  const side = (a: P, b: P) => (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])
  return cap.some(([a, b, c]) => {
    const s = [side(a, b), side(b, c), side(c, a)]
    return s.every((v) => v > 1e-6) || s.every((v) => v < -1e-6)
  })
}

function meshes(one: Shape, other: Shape, centre: number, turn: number, z: number) {
  const mine = capAt(one, z)
  const theirs = capAt(other, z).flat()
  const placed = theirs.map(([x, y]): readonly [number, number] => [
    centre + x * Math.cos(turn) - y * Math.sin(turn),
    x * Math.sin(turn) + y * Math.cos(turn),
  ])
  return {
    overlapping: placed.filter((p) => inside(p, mine)).length,
    deepest: Math.min(...placed.map(([x, y]) => Math.hypot(x, y))),
  }
}

function openEdges(shape: Shape) {
  const key = (p: P) => p.map((v) => (Math.round(v * 1e6) / 1e6 || 0).toFixed(6)).join(",")
  const edges = new Map<string, number>()
  for (const t of triangles(shape))
    for (let k = 0; k < 3; k++) {
      const a = key(t[k]!)
      const b = key(t[(k + 1) % 3]!)
      if (a === b) continue
      const edge = a < b ? `${a}|${b}` : `${b}|${a}`
      edges.set(edge, (edges.get(edge) ?? 0) + (a < b ? 1 : -1))
    }
  return [...edges.values()].filter((v) => v !== 0).length
}

describe("machine parts in a studio scene", () => {
  it("meshes two spur gears at their centre distance without overlap", () => {
    const small = { kind: "gear", module: 2, teeth: 12, width: 8, bore: 4 }
    const large = { kind: "gear", module: 2, teeth: 31, width: 8, bore: 10, hub: [30, 6] }
    for (const z of [-4, 4]) {
      const { overlapping, deepest } = meshes(small, large, 43, 0, z)
      expect(overlapping).toBe(0)
      expect(deepest).toBeLessThan(12 + 1)
    }
    expect(meshes(small, large, 41, 0, 4).overlapping).toBeGreaterThan(0)
  })

  it("meshes a helical pair of opposite hands along their whole width", () => {
    const left = { kind: "gear", module: 1.5, teeth: 18, width: 12, helix: 20 }
    const right = { kind: "gear", module: 1.5, teeth: 24, width: 12, helix: -20 }
    const turn = Math.PI / 24
    for (const z of [-6, 6]) expect(meshes(left, right, 31.5, turn, z).overlapping).toBe(0)
    const same = { ...right, helix: 20 }
    expect(meshes(left, same, 31.5, turn, 6).overlapping).toBeGreaterThan(0)
  })

  it("bounds the teeth count and the triangle budget", () => {
    expect(build({ kind: "gear", module: 1, teeth: 6, width: 4 }).length).toBeGreaterThan(0)
    const big = build({ kind: "gear", module: 1, teeth: 200, width: 20, helix: 30 }).length / meshBudget.triangle
    expect(big).toBeLessThan(meshBudget.triangles / 2)
    expect(() => build({ kind: "gear", module: 1, teeth: 5, width: 4 })).toThrow(/teeth.*6 to 200/)
    expect(() => build({ kind: "gear", module: 1, teeth: 201, width: 4 })).toThrow(/teeth.*6 to 200/)
    expect(() => build({ kind: "gear", module: 1, teeth: 12.5, width: 4 })).toThrow(/whole number/)
  })

  it.each([
    [0, -20, 0],
    [4.3, -15.1, 0],
    [3, -15.1, 25],
  ])("fits a bolt at %s to a nut at %s turned %s degrees", (head, base, turn) => {
    const placed = (shape: Shape, height: number) => {
      const { faces } = readStudio({
        camera: { azimuth: 90, elevation: 45 },
        studio: { materials: [{ name: "Steel", finish: "steel" }] },
        parts: [
          { name: "Part", material: "Steel", shape, at: [0, 0, height], rotate: [0, 0, height === base ? turn : 0] },
        ],
      })
      const points: P[] = []
      for (let i = 0; i < faces.length; i += stride)
        for (const j of [i, i + 6, i + 12]) {
          const y = (faces[j + 1]! + faces[j + 2]!) * Math.SQRT1_2
          const z = (faces[j + 2]! - faces[j + 1]!) * Math.SQRT1_2
          if (z > base + 1 && z < base + 5.8) points.push([-faces[j]!, y, z])
        }
      return points
    }
    const bolt = placed({ kind: "fastener", form: "hex bolt", size: "M8", length: 30 }, head)
    const nut = placed({ kind: "fastener", form: "hex nut", size: "M8" }, base)
    const pitch = 1.25
    const phase = ([x, y, z]: P) => {
      const turn = Math.atan2(y, x) / (2 * Math.PI)
      const u = z / pitch - turn
      return Math.round((u - Math.floor(u)) * 1e6) % 1e6
    }
    const flank = new Map(nut.map((p) => [phase(p), Math.hypot(p[0], p[1])]))
    const gaps = bolt.map((p) => flank.get(phase(p))! - Math.hypot(p[0], p[1]))
    expect(gaps.length).toBeGreaterThan(100)
    expect(Math.min(...gaps)).toBeCloseTo(0.03 * pitch, 6)
    expect(Math.max(...gaps)).toBeCloseTo(0.03 * pitch, 6)
    const reach = Math.max(...bolt.map((p) => Math.hypot(p[0], p[1])))
    expect(reach).toBeGreaterThan(Math.min(...flank.values()))
  })

  it.each([
    { kind: "gear", module: 2, teeth: 20, width: 6, bore: 5, hub: [20, 5] },
    { kind: "gear", module: 1, teeth: 15, width: 10, helix: 25 },
    { kind: "thread", size: "M10", length: 20 },
    { kind: "thread", size: "M10", length: 12, internal: true, hand: "left" },
    { kind: "fastener", form: "hex bolt", size: "M6", length: 40 },
    { kind: "fastener", form: "socket screw", size: "M5", length: 16 },
    { kind: "fastener", form: "hex nut", size: "M12" },
    { kind: "fastener", form: "washer", size: "M12" },
  ])("closes the surface of $kind $form", (shape) => {
    expect(openEdges(shape)).toBe(0)
  })

  it("refuses a wrong field and names the fix", () => {
    expect(() => build({ kind: "gear", module: 1, teeth: 20, width: 4, colour: 1 })).toThrow(/gear takes .* not colour/)
    expect(() => build({ kind: "fastener", form: "hex bolt", size: "M7", length: 20 })).toThrow(/M3, M4/)
    expect(() => build({ kind: "fastener", form: "hex nut", size: "M8", length: 20 })).toThrow(
      /hex nut takes no length/,
    )
    expect(() => build({ kind: "fastener", form: "rivet", size: "M8" })).toThrow(/"hex bolt", "socket screw"/)
    expect(() => build({ kind: "thread", size: "M8", pitch: 1, length: 9 })).toThrow(/size or diameter and pitch/)
    expect(() => build({ kind: "gear", module: 2, teeth: 20, width: 6, hub: [50, 4] })).toThrow(/hub diameter/)
    expect(() => build({ kind: "thread", diameter: 2, pitch: 0.1, length: 100 })).toThrow(/400 turns/)
  })

  it("writes a gearbox in a small share of the bytes its mesh would take", () => {
    const shape = { kind: "gear", module: 2, teeth: 40, width: 10, bore: 8, hub: [24, 6] }
    const flat = Array.from(build(shape))
    const vertices: number[][] = []
    for (let at = 0; at < flat.length; at += meshBudget.vertex)
      vertices.push(flat.slice(at, at + 3).map((v) => Math.round(v * 100) / 100))
    const mesh = {
      kind: "mesh",
      vertices,
      faces: vertices
        .map((_, at) => at)
        .filter((at) => at % 3 === 0)
        .map((at) => [at, at + 1, at + 2]),
    }
    expect(JSON.stringify(mesh).length / JSON.stringify(shape).length).toBeGreaterThan(1000)
  })

  it("draws a bolted joint in a studio scene", () => {
    const studio = { materials: [{ name: "Steel", finish: "steel" }] }
    const parts = [
      {
        name: "Bolt",
        material: "Steel",
        shape: { kind: "fastener", form: "hex bolt", size: "M10", length: 40 },
        at: [30, 0, 12],
        repeat: { count: 6, turn: 60 },
      },
      {
        name: "Nut",
        material: "Steel",
        shape: { kind: "fastener", form: "hex nut", size: "M10" },
        at: [30, 0, -18],
        repeat: { count: 6, turn: 60 },
      },
      { name: "Gear", material: "Steel", shape: { kind: "gear", module: 3, teeth: 30, width: 12, bore: 15 } },
    ]
    expect(readStudio({ studio, parts }).faces.length).toBeGreaterThan(0)
  })
})
