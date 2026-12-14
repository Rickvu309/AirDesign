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

const area = (triangles: readonly Triangle[]) =>
  triangles.reduce((sum, [a, b, c]) => sum + sizeOf(crossOf(minus(b.p, a.p), minus(c.p, a.p))) / 2, 0)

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

function expectSound(triangles: readonly Triangle[]) {
  expect(triangles.length).toBeGreaterThan(0)
  for (const [a, b, c] of triangles) {
    for (const v of [a, b, c]) expect(sizeOf(v.n)).toBeCloseTo(1, 6)
    const facing = crossOf(minus(b.p, a.p), minus(c.p, a.p))
    if (sizeOf(facing) < 1e-9) continue
    const shared: Point = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]]
    expect(dotOf(facing, shared)).toBeGreaterThan(0)
  }
}

function expectClosed(triangles: readonly Triangle[], expected: number, tolerance: number) {
  expectSound(triangles)
  expect(openEdges(triangles)).toBe(0)
  expect(Math.abs(volume(triangles) - expected) / expected).toBeLessThan(tolerance)
}

const refusal = (raw: unknown) => {
  try {
    run(raw)
  } catch (error) {
    if (error instanceof BlockPropertyError) return `${error.field}: ${error.message}`
    throw error
  }
  return "drawn"
}

describe("triangulate", () => {
  it("draws a sharp box as twelve triangles with flat outward normals", () => {
    const triangles = run({ kind: "box", size: [4, 2, 6], bevel: 0 })
    expect(triangles).toHaveLength(12)
    expectClosed(triangles, 48, 1e-9)
    for (const [a, b, c] of triangles) expect(new Set([a.n, b.n, c.n].map(key)).size).toBe(1)
  })

  it("rounds a bevelled box with smooth normals across its edges", () => {
    const [w, d, h, r] = [4, 2, 6, 0.5]
    const [a, b, c] = [w - 2 * r, d - 2 * r, h - 2 * r]
    const exact =
      a * b * c + 2 * r * (a * b + b * c + c * a) + Math.PI * r * r * (a + b + c) + (4 / 3) * Math.PI * r ** 3
    const triangles = run({ kind: "box", size: [w, d, h], bevel: r })
    expectClosed(triangles, exact, 0.01)
    const corner = triangles.flat().find((v) => v.p.every((value, at) => Math.abs(value) > [w, d, h][at]! / 2 - r))!
    expect(corner.n.every((value) => Math.abs(value) > 0.1)).toBe(true)
    expect(Math.max(...triangles.flat().map((v) => Math.abs(v.p[2])))).toBeCloseTo(3, 9)
  })

  it("rounds a box whose bevel is half its thinnest side", () => {
    expectClosed(run({ kind: "box", size: [2, 2, 2], bevel: 1 }), (4 / 3) * Math.PI, 0.04)
  })

  it("draws a sphere whose points and normals lie on the true sphere", () => {
    const triangles = run({ kind: "sphere", radius: 3, segments: 32 })
    expectClosed(triangles, 36 * Math.PI, 0.02)
    for (const v of triangles.flat()) {
      expect(sizeOf(v.p)).toBeCloseTo(3, 9)
      expect(dotOf(v.n, v.p) / 3).toBeCloseTo(1, 9)
    }
  })

  it("draws a cylinder centred on z with a true hole through it", () => {
    const triangles = run({ kind: "cylinder", radius: 5, height: 4, bore: 2, segments: 64, bevel: 0 })
    expectClosed(triangles, Math.PI * (25 - 4) * 4 * Math.sin((2 * Math.PI) / 64) * (64 / (2 * Math.PI)), 1e-6)
    const radii = triangles.flat().map((v) => Math.hypot(v.p[0], v.p[1]))
    expect(Math.min(...radii)).toBeCloseTo(2, 9)
    expect(Math.min(...triangles.flat().map((v) => v.p[2]))).toBeCloseTo(-2, 9)
    const wall = triangles.flat().filter((v) => Math.abs(Math.hypot(v.p[0], v.p[1]) - 2) < 1e-9 && v.n[2] === 0)
    expect(wall.length).toBeGreaterThan(0)
    for (const v of wall) expect(dotOf(v.n, [v.p[0], v.p[1], 0])).toBeLessThan(0)
  })

  it("chamfers a cylinder's rims with smooth rounded edges", () => {
    const plain = run({ kind: "cylinder", radius: 5, height: 4, bevel: 0 })
    const rounded = run({ kind: "cylinder", radius: 5, height: 4, bevel: 1 })
    expectClosed(rounded, volume(plain), 0.05)
    expect(volume(rounded)).toBeLessThan(volume(plain))
    const rim = rounded.flat().filter((v) => v.n[2] > 0.3 && v.n[2] < 0.95)
    expect(rim.length).toBeGreaterThan(0)
    const capNormals = rounded
      .flat()
      .filter((v) => v.p[2] > 2 - 1e-9)
      .map((v) => v.n[2])
    expect(Math.min(...capNormals)).toBeCloseTo(1, 9)
    const boredBevel = run({ kind: "cylinder", radius: 5, height: 4, bore: 2, bevel: 0.5 })
    expectSound(boredBevel)
    expect(openEdges(boredBevel)).toBe(0)
  })

  it("draws a torus with the volume Pappus gives", () => {
    expectClosed(run({ kind: "torus", radius: 6, tube: 1.5, segments: 96 }), 2 * Math.PI ** 2 * 6 * 1.5 ** 2, 0.01)
  })

  it("turns a lathe profile into a closed solid with sharp corners kept", () => {
    const triangles = run({
      kind: "lathe",
      profile: [
        [0, 0],
        [0, 5],
        [10, 5],
        [10, 0],
      ],
      segments: 64,
      bevel: 0,
    })
    expectClosed(triangles, 250 * Math.PI, 0.01)
    const rim = triangles.flat().filter((v) => Math.abs(Math.hypot(v.p[0], v.p[1]) - 5) < 1e-9)
    expect(new Set(rim.map((v) => Math.abs(v.n[2]).toFixed(9)))).toEqual(new Set(["0.000000000", "1.000000000"]))
    const capTop = triangles.filter((tri) => tri.every((v) => v.p[2] === 10))
    expect(capTop.length).toBeGreaterThan(0)
    for (const v of capTop.flat()) expect(v.n[2]).toBeCloseTo(1, 9)
  })

  it("smooths a densely traced lathe curve and accepts either direction", () => {
    const bowl = Array.from({ length: 17 }, (_, at): [number, number] => {
      const angle = (Math.PI * at) / 16 - Math.PI / 2
      return [4 * Math.sin(angle), 4 * Math.cos(angle)]
    })
    const forward = run({ kind: "lathe", profile: bowl })
    const backward = run({ kind: "lathe", profile: [...bowl].reverse() })
    expectClosed(forward, (256 / 3) * Math.PI, 0.03)
    expect(volume(backward)).toBeCloseTo(volume(forward), 9)
    for (const v of forward.flat()) expect(dotOf(v.n, v.p) / 4).toBeGreaterThan(0.98)
  })

  it("sweeps a tube along a bent path with smooth round bends", () => {
    const straight = run({
      kind: "tube",
      points: [
        [0, 0, 0],
        [0, 0, 10],
      ],
      radius: 1,
      segments: 32,
    })
    expectClosed(straight, 10 * 16 * Math.sin(Math.PI / 16), 1e-9)
    const bent = run({
      kind: "tube",
      points: [
        [0, 0, 0],
        [10, 0, 0],
        [10, 10, 0],
        [10, 10, 10],
      ],
      radius: 0.5,
    })
    expectSound(bent)
    expect(openEdges(bent)).toBe(0)
    const centres = new Set(bent.flat().map((v) => key(minus(v.p, [v.n[0] * 0.5, v.n[1] * 0.5, v.n[2] * 0.5]))))
    expect(centres.size).toBeGreaterThan(4 + 2 * 6)
    expect([...centres].some((each) => each.startsWith("10.00000,0.00000,0.00000"))).toBe(true)
  })

  it("extrudes a non-convex outline into a closed prism", () => {
    const outline = [
      [0, 0],
      [4, 0],
      [4, 1],
      [1, 1],
      [1, 3],
      [0, 3],
    ]
    const triangles = run({ kind: "extrude", outline, height: 2, bevel: 0 })
    expectClosed(triangles, 12, 1e-9)
    const top = triangles.filter((tri) => tri.every((v) => v.p[2] === 1 && v.n[2] === 1))
    expect(area(top)).toBeCloseTo(6, 9)
    expect(volume(run({ kind: "extrude", outline: [...outline].reverse(), height: 2, bevel: 0 }))).toBeCloseTo(12, 9)
  })

  it("bores holes through an extrude with walls facing into each hole", () => {
    const square = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]
    const slot = [
      [6, 6],
      [8, 6],
      [8, 8],
      [6, 8],
    ]
    const ring = (n: number) => (n / 2) * Math.sin((2 * Math.PI) / n)
    for (const [outline, window] of [
      [square, slot],
      [[...square].reverse(), [...slot].reverse()],
    ]) {
      const triangles = run({
        kind: "extrude",
        outline,
        height: 2,
        bevel: 0,
        holes: [{ outline: window }, { center: [3, 3], radius: 1, segments: 16 }],
      })
      expectClosed(triangles, (100 - 4 - ring(16)) * 2, 1e-9)
      const walls = triangles.flat().filter((v) => v.n[2] === 0 && Math.hypot(v.p[0] - 3, v.p[1] - 3) < 1.01)
      expect(walls.length).toBeGreaterThan(0)
      for (const v of walls) expect(v.n[0] * (3 - v.p[0]) + v.n[1] * (3 - v.p[1])).toBeGreaterThan(0.9)
    }
  })

  it("bores the nine holes of a motor mounting plate", () => {
    const outline = [
      [7.21, 14.28],
      [2.48, 15.81],
      [-2.48, 15.81],
      [-7.21, 14.28],
      [-16.97, 24.04],
      [-18.59, 25.13],
      [-20.51, 25.51],
      [-22.42, 25.13],
      [-24.04, 24.04],
      [-25.13, 22.42],
      [-25.51, 20.51],
      [-25.13, 18.59],
      [-24.04, 16.97],
      [-14.28, 7.21],
      [-15.81, 2.48],
      [-15.81, -2.48],
      [-14.28, -7.21],
      [-24.04, -16.97],
      [-25.13, -18.59],
      [-25.51, -20.51],
      [-25.13, -22.42],
      [-24.04, -24.04],
      [-22.42, -25.13],
      [-20.51, -25.51],
      [-18.59, -25.13],
      [-16.97, -24.04],
      [-7.21, -14.28],
      [-2.48, -15.81],
      [2.48, -15.81],
      [7.21, -14.28],
      [16.97, -24.04],
      [18.59, -25.13],
      [20.51, -25.51],
      [22.42, -25.13],
      [24.04, -24.04],
      [25.13, -22.42],
      [25.51, -20.51],
      [25.13, -18.59],
      [24.04, -16.97],
      [14.28, -7.21],
      [15.81, -2.48],
      [15.81, 2.48],
      [14.28, 7.21],
      [24.04, 16.97],
      [25.13, 18.59],
      [25.51, 20.51],
      [25.13, 22.42],
      [24.04, 24.04],
      [22.42, 25.13],
      [20.51, 25.51],
      [18.59, 25.13],
      [16.97, 24.04],
    ]
    const holes = [
      { center: [0, 0], radius: 6.5, segments: 40 },
      ...[7.42, 20.51].flatMap((at) =>
        [
          [1, 1],
          [-1, 1],
          [-1, -1],
          [1, -1],
        ].map(([x, y]) => ({ center: [x! * at, y! * at], radius: 1.7, segments: 16 })),
      ),
    ]
    const solid = volume(run({ kind: "extrude", outline, height: 3, bevel: 0 }))
    const bored = run({ kind: "extrude", outline, height: 3, bevel: 0, holes })
    expectClosed(
      bored,
      solid - 3 * (20 * 6.5 ** 2 * Math.sin(Math.PI / 20) + 8 * 8 * 1.7 ** 2 * Math.sin(Math.PI / 8)),
      1e-9,
    )
  })

  it("draws a raw mesh with creased normals unless normals are given", () => {
    const vertices = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]
    const faces = [
      [0, 2, 1],
      [0, 1, 3],
      [0, 3, 2],
      [1, 2, 3],
    ]
    const triangles = run({ kind: "mesh", vertices, faces })
    expectClosed(triangles, 1 / 6, 1e-9)
    for (const tri of triangles) expect(new Set(tri.map((v) => key(v.n))).size).toBe(1)
    const given = run({
      kind: "mesh",
      vertices,
      faces,
      normals: [
        [0, 0, -2],
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    })
    expect(given[0]![0].n).toEqual([0, 0, -1])
  })

  it("smooths a raw mesh across shallow folds", () => {
    const triangles = run({
      kind: "mesh",
      vertices: [
        [0, 0, 0],
        [1, 0, 0.1],
        [1, 1, 0],
        [0, 1, 0.1],
      ],
      faces: [
        [0, 1, 2],
        [0, 2, 3],
      ],
    })
    const at0 = triangles.flatMap((tri) => tri.filter((v) => key(v.p) === key([0, 0, 0])))
    expect(key(at0[0]!.n)).toBe(key(at0[1]!.n))
  })

  it("refuses shapes it cannot draw with a reason", () => {
    expect(refusal(null)).toBe("parts: figure: give each shape as an object with a kind")
    expect(refusal({ kind: "cone" })).toMatch(/kind is one of box, cylinder/)
    expect(refusal({ kind: "box", size: [1, 1, 1], at: [0, 0, 0] })).toBe(
      "parts: figure: a box takes size, bevel, chamfer, not at",
    )
    expect(refusal({ kind: "box", size: [1, 1] })).toMatch(/size as \[width, depth, height\]/)
    expect(refusal({ kind: "box", size: [1, 2, 3], bevel: 0.6 })).toMatch(/at most half its smallest side/)
    expect(refusal({ kind: "cylinder", radius: 2, height: 1, bore: 2 })).toMatch(/bore must be narrower/)
    expect(refusal({ kind: "cylinder", radius: 2, height: 1, bevel: 0.6 })).toMatch(/bevel can be at most/)
    expect(refusal({ kind: "sphere", radius: 1, segments: 7 })).toMatch(/segments as a whole number from 8 to 128/)
    expect(refusal({ kind: "sphere", radius: Number.NaN })).toMatch(/radius as a number/)
    expect(refusal({ kind: "torus", radius: 1, tube: 1 })).toMatch(/tube thinner/)
    expect(
      refusal({
        kind: "lathe",
        profile: [
          [0, -1],
          [1, 1],
          [2, 1],
        ],
      }),
    ).toMatch(/r at least 0/)
    expect(
      refusal({
        kind: "extrude",
        outline: [
          [0, 0],
          [2, 2],
          [2, 0],
          [0, 2],
        ],
        height: 1,
      }),
    ).toMatch(/crosses or touches itself/)
    expect(
      refusal({
        kind: "extrude",
        outline: [
          [0, 0],
          [1, 0],
          [2, 0],
        ],
        height: 1,
      }),
    ).toMatch(/doubles back|no area/)
    expect(
      refusal({
        kind: "tube",
        points: [
          [0, 0, 0],
          [1, 0, 0],
          [0, 0, 0],
        ],
        radius: 0.1,
      }),
    ).toMatch(/turns back/)
    expect(
      refusal({
        kind: "mesh",
        vertices: [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ],
        faces: [[0, 1, 3]],
      }),
    ).toMatch(/vertex numbers from 0 to 2/)
    expect(
      refusal({
        kind: "mesh",
        vertices: [
          [0, 0, 0],
          [1, 0, 0],
          [2, 0, 0],
        ],
        faces: [[0, 1, 2]],
      }),
    ).toMatch(/no area/)
    expect(
      refusal({ kind: "extrude", outline: Array.from({ length: 300 }, (_, at) => [at, at % 2]), height: 1 }),
    ).toMatch(/3 to 256 entries/)
  })

  it("refuses extrude holes that touch, nest, overlap, leave or vanish", () => {
    const outline = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]
    const bored = (...holes: unknown[]) => refusal({ kind: "extrude", outline, height: 1, holes })
    const disc = (x: number, y: number, radius: number) => ({ center: [x, y], radius, segments: 16 })
    expect(bored(disc(5, 5, 5))).toMatch(/hole 1 touches the outline/)
    expect(bored(disc(9.995, 5, 1))).toMatch(/hole 1 touches the outline/)
    expect(bored(disc(20, 20, 1))).toMatch(/hole 1 lies outside the outline/)
    expect(bored(disc(3, 3, 1), disc(4, 3, 1))).toMatch(/hole 2 touches hole 1/)
    expect(bored(disc(5, 5, 3), disc(5, 5, 1))).toMatch(/hole 2 sits inside hole 1/)
    expect(bored(disc(5, 5, 1), disc(5, 5, 3))).toMatch(/hole 1 sits inside hole 2/)
    expect(
      bored({
        outline: [
          [2, 2],
          [3, 2],
          [4, 2],
        ],
      }),
    ).toMatch(/extrude hole 1 (doubles back|encloses no area)/)
    expect(bored(disc(5, 5, 0.001))).toMatch(/radius as a number from 0.01/)
    expect(bored({ center: [5, 5] })).toMatch(/give each extrude hole as/)
    expect(bored({ center: [5, 5], radius: 1, outline })).toMatch(/give each extrude hole as/)
    expect(bored()).toMatch(/holes as a list of 1 to 64 entries/)
    expect(
      refusal({
        kind: "extrude",
        outline: [
          [0, 0],
          [1000, 0],
          [1000, 1000],
          [0, 1000],
        ],
        height: 1,
        holes: Array.from({ length: 7 }, (_, at) => ({ center: [100 + at * 120, 500], radius: 50, segments: 128 })),
      }),
    ).toMatch(/at most 768 points in all, here 896/)
  })

  it("stops at the caller's triangle limit without finishing the shape", () => {
    let drawn = 0
    const limit = (): void => {
      drawn += 1
      if (drawn > 1000) throw new Error("too many triangles")
    }
    expect(() => triangulate({ kind: "sphere", radius: 1, segments: 128 }, limit)).toThrow("too many triangles")
    expect(drawn).toBe(1001)
  })
})
