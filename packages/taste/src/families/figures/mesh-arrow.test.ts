import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { studioRead } from "./studio-checks.js"
import { trianglesOf } from "./studio-geometry.js"
import { readStudio } from "./studio-scene.js"

type Vertex = { readonly p: Point; readonly n: Point }
type Triangle = readonly [Vertex, Vertex, Vertex]

const run = (raw: unknown): readonly Triangle[] => {
  const flat = trianglesOf(raw, 120_000)
  const vertex = (at: number): Vertex => ({
    p: [flat[at]!, flat[at + 1]!, flat[at + 2]!],
    n: [flat[at + 3]!, flat[at + 4]!, flat[at + 5]!],
  })
  const out: Triangle[] = []
  for (let at = 0; at < flat.length; at += 18) out.push([vertex(at), vertex(at + 6), vertex(at + 12)])
  return out
}

const refusal = (raw: unknown) => {
  try {
    run(raw)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return ""
}

const corners = (triangles: readonly Triangle[]) => triangles.flatMap((tri) => tri.map((v) => v.p))
const span = (points: readonly Point[], axis: number) => {
  const values = points.map((p) => p[axis]!)
  return [Math.min(...values), Math.max(...values)]
}
const radial = (p: Point) => Math.hypot(p[1], p[2])

describe("a studio arrow", () => {
  it("runs a shaft along its points and ends in a wider pointed head at the last point", () => {
    const drawn = corners(
      run({
        kind: "arrow",
        points: [
          [0, 0, 0],
          [40, 0, 0],
        ],
        radius: 1,
      }),
    )
    const [low, high] = span(drawn, 0)
    expect(low).toBeCloseTo(0, 6)
    expect(high).toBeCloseTo(40, 6)
    expect(drawn.filter((p) => Math.abs(p[0] - 40) < 1e-6).every((p) => radial(p) < 1e-6)).toBe(true)
    const near = (x: number) => Math.max(...drawn.filter((p) => Math.abs(p[0] - x) < 1e-6).map(radial))
    expect(near(0)).toBeCloseTo(1, 6)
    expect(Math.max(...drawn.map(radial))).toBeCloseTo(2.5, 6)
    expect(Math.max(...drawn.filter((p) => radial(p) > 2.4).map((p) => p[0]))).toBeCloseTo(34, 6)
  })

  it("takes a head length and points both ways", () => {
    const drawn = corners(
      run({
        kind: "arrow",
        points: [
          [0, 0, 0],
          [40, 0, 0],
        ],
        radius: 1,
        head: 10,
        both: true,
      }),
    )
    const wide = drawn.filter((p) => radial(p) > 2.4).map((p) => p[0])
    expect(Math.min(...wide)).toBeCloseTo(10, 6)
    expect(Math.max(...wide)).toBeCloseTo(30, 6)
    expect(drawn.filter((p) => Math.abs(p[0]) < 1e-6).every((p) => radial(p) < 1e-6)).toBe(true)
  })

  it("turns around its z axis along an arc and stops at the arc's end", () => {
    const drawn = corners(run({ kind: "arrow", arc: [20, 270], radius: 1 }))
    for (const p of drawn) expect(Math.hypot(p[0], p[1])).toBeGreaterThan(20 - 2.6)
    for (const p of drawn) expect(Math.hypot(p[0], p[1])).toBeLessThan(20 + 2.6)
    expect(drawn.some((p) => Math.hypot(p[0], p[1] + 20, p[2]) < 1e-6)).toBe(true)
    expect(drawn.some((p) => p[0] > 17 && Math.abs(p[1]) < 0.5)).toBe(true)
    expect(drawn.some((p) => p[0] > 0.5 && p[1] < -5)).toBe(false)
  })

  it("names the field and the fix when it refuses", () => {
    expect(refusal({ kind: "arrow", radius: 1 })).toMatch(/an arrow needs points .* or arc/)
    expect(
      refusal({
        kind: "arrow",
        arc: [10, 90],
        points: [
          [0, 0, 0],
          [1, 0, 0],
        ],
        radius: 1,
      }),
    ).toMatch(/takes points or arc, not both/)
    expect(
      refusal({ kind: "arrow", points: Array.from({ length: 33 }, (_, at) => [at, at % 2, 0]), radius: 0.1 }),
    ).toMatch(/points as a list of 2 to 32/)
    expect(refusal({ kind: "arrow", arc: [10, 400], radius: 1 })).toMatch(/arc as \[radius, degrees\]/)
    expect(
      refusal({
        kind: "arrow",
        points: [
          [0, 0, 0],
          [4, 0, 0],
        ],
        radius: 1,
      }),
    ).toMatch(/head .* longer than half the arrow: lower head or radius, or lengthen the path/)
    expect(refusal({ kind: "arrow", arc: [10, 90], radius: 1, color: "red" })).toMatch(
      /takes points, arc, radius, head, both, segments, not color/,
    )
  })
})

describe("the floating check", () => {
  const said = (parts: readonly Record<string, unknown>[]) => {
    const raw = {
      camera: { azimuth: 35, elevation: 25 },
      studio: { materials: [{ name: "Steel", finish: "steel" }] },
      parts,
    }
    const read = readStudio(raw)
    return studioRead(
      read,
      read,
      parts.map((part) => String((part.shape as { kind: string }).kind)),
    ).geometry.map(({ code, says }) => `${code}: ${says}`)
  }
  const base = { name: "Base", material: "Steel", shape: { kind: "box", size: [60, 60, 10] }, at: [0, 0, 5] }

  it("lets flow arrows and a turn arc hang beside a part but still names a floating block", () => {
    const flow = {
      name: "Flow",
      material: "Steel",
      shape: {
        kind: "arrow",
        points: [
          [-30, 0, 40],
          [0, 10, 50],
          [30, 0, 40],
        ],
        radius: 1,
      },
    }
    const turn = {
      name: "Turn",
      material: "Steel",
      shape: { kind: "arrow", arc: [12, 270], radius: 0.8 },
      at: [0, 0, 70],
    }
    expect(said([base, flow, turn])).toEqual([])
    const alone = said([
      base,
      { name: "Block", material: "Steel", shape: { kind: "box", size: [20, 20, 20] }, at: [0, 0, 63.7] },
    ])
    expect(alone).toHaveLength(1)
    const far = {
      ...flow,
      shape: {
        kind: "arrow",
        points: [
          [-400, -300, -200],
          [400, 300, 500],
        ],
        radius: 4,
      },
    }
    expect(
      said([
        base,
        { name: "Block", material: "Steel", shape: { kind: "box", size: [20, 20, 20] }, at: [0, 0, 63.7] },
        far,
      ]),
    ).toEqual(alone)
    const block = { name: "Block", material: "Steel", shape: { kind: "box", size: [20, 20, 20] }, at: [0, 0, 60] }
    expect(said([base, flow, block])).toEqual(said([base, block]))
    expect(said([base, block])).toHaveLength(1)
    const bridge = {
      name: "Bridge",
      material: "Steel",
      shape: {
        kind: "arrow",
        points: [
          [0, 0, 5],
          [0, 0, 85],
        ],
        radius: 2,
      },
    }
    expect(said([base, bridge, block])).toEqual(said([base, block]))
    const low = { ...turn, at: [0, 0, -30] }
    expect(said([base, low])).toEqual([])
  })
})
