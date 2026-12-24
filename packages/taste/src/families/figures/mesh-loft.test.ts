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

const key = (p: Point) => p.map((value) => (Math.round(value * 1e6) / 1e6 || 0).toFixed(6)).join(",")

function openEdges(triangles: readonly Triangle[]) {
  const edges = new Map<string, number>()
  for (const tri of triangles) {
    const keys = tri.map((v) => key(v.p))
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

const centroid = (triangles: readonly Triangle[]): Point => {
  const all = triangles.flatMap((tri) => tri.map((v) => v.p))
  const sum = all.reduce<Point>((total, p) => [total[0] + p[0], total[1] + p[1], total[2] + p[2]], [0, 0, 0])
  return [sum[0] / all.length, sum[1] / all.length, sum[2] / all.length]
}

function expectClosed(triangles: readonly Triangle[]) {
  expect(triangles.length).toBeGreaterThan(0)
  for (const [a, b, c] of triangles) {
    for (const v of [a, b, c]) expect(sizeOf(v.n)).toBeCloseTo(1, 9)
    const facing = crossOf(minus(b.p, a.p), minus(c.p, a.p))
    expect(sizeOf(facing)).toBeGreaterThan(1e-9)
    const shared: Point = [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]]
    expect(dotOf(facing, shared)).toBeGreaterThan(0)
  }
  expect(openEdges(triangles)).toBe(0)
  expect(volume(triangles)).toBeGreaterThan(0)
}

const polygon = (segments: number, rx: number, ry: number) =>
  (segments / 2) * Math.sin((2 * Math.PI) / segments) * rx * ry

const sideNormals = (triangles: readonly Triangle[]) =>
  triangles.flatMap((tri) => tri.filter((v) => Math.abs(v.n[2]) < 0.999))

const pointsAt = (triangles: readonly Triangle[], z: number) => {
  const seen = new Map<string, Point>()
  for (const tri of triangles) for (const v of tri) if (Math.abs(v.p[2] - z) < 1e-9) seen.set(key(v.p), v.p)
  return [...seen.values()]
}

describe("loft", () => {
  it("closes a straight ellipse prism with the exact polygon volume", () => {
    const triangles = run({
      kind: "loft",
      sections: [
        [0, 2, 1],
        [3, 2, 1],
      ],
      segments: 32,
    })
    expectClosed(triangles)
    expect(triangles).toHaveLength(2 * 32 * 2)
    expect(volume(triangles)).toBeCloseTo(polygon(32, 2, 1) * 3, 9)
    for (const v of sideNormals(triangles)) expect(v.n[2]).toBeCloseTo(0, 9)
  })

  it("spans a frustum with straight lines and the exact frustum volume", () => {
    const triangles = run({
      kind: "loft",
      sections: [
        [0, 2, 2],
        [4, 1, 1],
      ],
      segments: 48,
    })
    expectClosed(triangles)
    const big = polygon(48, 2, 2)
    const small = polygon(48, 1, 1)
    expect(volume(triangles)).toBeCloseTo((4 / 3) * (big + small + Math.sqrt(big * small)), 9)
    expect(pointsAt(triangles, 2)).toHaveLength(0)
    for (const v of sideNormals(triangles)) expect(v.n[2]).toBeCloseTo(1 / Math.sqrt(17), 9)
  })

  it("lands every section exactly, centred, twisted and squared", () => {
    const sections = [
      [0, 2, 1],
      [1, 1.5, 0.5, 0.5, -0.25],
      [2, 1, 2, -1, 1, 30],
    ]
    const triangles = run({ kind: "loft", sections, power: 4, segments: 16 })
    expectClosed(triangles)
    const top = pointsAt(triangles, 2)
    const turn = (30 * Math.PI) / 180
    const expected: readonly Point[] = [
      [-1 + Math.cos(turn), 1 + Math.sin(turn), 2],
      [-1 - 2 * Math.sin(turn), 1 + 2 * Math.cos(turn), 2],
      [-1 - Math.cos(turn), 1 - Math.sin(turn), 2],
    ]
    for (const p of expected) expect(top.some((q) => sizeOf(minus(p, q)) < 1e-9)).toBe(true)
    const middle = pointsAt(triangles, 1)
    expect(middle).toHaveLength(16)
    for (const p of [
      [2, -0.25, 1],
      [0.5, 0.25, 1],
      [-1, -0.25, 1],
    ] as const)
      expect(middle.some((q) => sizeOf(minus(p, q)) < 1e-9)).toBe(true)
    const diagonal = middle.find((q) => Math.abs(q[0] - 0.5 - 1.5 * 2 ** -0.25) < 1e-9)
    expect(diagonal).toBeDefined()
  })

  it("rounds a rectangle as power rises, filling more of its box", () => {
    const area = (power: number) =>
      volume(
        run({
          kind: "loft",
          sections: [
            [0, 1, 1],
            [1, 1, 1],
          ],
          power,
          segments: 128,
        }),
      )
    const round = area(2)
    const squarer = area(4)
    const squarest = area(8)
    expect(round).toBeCloseTo(polygon(128, 1, 1), 9)
    expect(Math.abs(squarer - 3.708) / 3.708).toBeLessThan(0.01)
    expect(squarest).toBeGreaterThan(squarer)
    expect(squarest).toBeLessThan(4)
  })

  it("keeps a tilted loft's volume, like a leaning stack of coins", () => {
    const upright = volume(
      run({
        kind: "loft",
        sections: [
          [0, 1, 1],
          [2, 1, 1],
        ],
      }),
    )
    const tilted = run({
      kind: "loft",
      sections: [
        [0, 1, 1],
        [1, 1, 1, 0.5, 0.25],
        [2, 1, 1, 1, 0.5],
      ],
    })
    expectClosed(tilted)
    expect(volume(tilted)).toBeCloseTo(upright, 9)
    expect(centroid(tilted)[0]).toBeGreaterThan(0.4)
  })

  it("twists smoothly through extra rings without pinching", () => {
    const flat = run({
      kind: "loft",
      sections: [
        [0, 2, 1],
        [3, 2, 1],
      ],
      segments: 32,
    })
    const twisted = run({
      kind: "loft",
      sections: [
        [0, 2, 1],
        [3, 2, 1, 0, 0, 90],
      ],
      segments: 32,
    })
    expectClosed(twisted)
    expect(twisted.length).toBeGreaterThan(flat.length)
    expect(volume(twisted) / volume(flat)).toBeGreaterThan(0.95)
    expect(volume(twisted)).toBeLessThan(3 * Math.PI * 2 * 1)
    const middle = pointsAt(twisted, 1.5)
    expect(middle).toHaveLength(32)
    const turn = Math.PI / 4
    expect(middle.some((q) => sizeOf(minus([2 * Math.cos(turn), 2 * Math.sin(turn), 1.5], q)) < 1e-9)).toBe(true)
  })

  it("winds a long twist across many sections and stays closed", () => {
    const sections = Array.from({ length: 9 }, (_, at) => [at, 1.5 - 0.1 * at, 0.6, 0.2 * at, 0, at * 80])
    const triangles = run({ kind: "loft", sections, power: 5, segments: 24 })
    expectClosed(triangles)
  })

  it("shades the sides smoothly across a section", () => {
    const triangles = run({
      kind: "loft",
      sections: [
        [0, 1, 1],
        [1, 1.5, 1.5],
        [2, 1, 1],
      ],
      segments: 16,
    })
    expectClosed(triangles)
    const waist = triangles.flatMap((tri) => tri.filter((v) => Math.abs(v.p[2] - 1) < 1e-9))
    const byPoint = new Map<string, Point[]>()
    for (const v of waist) byPoint.set(key(v.p), [...(byPoint.get(key(v.p)) ?? []), v.n])
    for (const normals of byPoint.values())
      for (const n of normals) {
        expect(sizeOf(minus(n, normals[0]!))).toBeLessThan(1e-9)
        expect(n[2]).toBeCloseTo(0, 9)
      }
  })

  it("keeps hard flat caps", () => {
    const triangles = run({
      kind: "loft",
      sections: [
        [-1, 1, 2, 0.3, 0.2, 10],
        [1, 2, 1],
      ],
    })
    expectClosed(triangles)
    const caps = triangles.filter((tri) => tri.every((v) => Math.abs(v.n[2]) === 1))
    expect(caps).toHaveLength(2 * 48)
    for (const tri of caps) {
      const z = tri[0].p[2]
      for (const v of tri) {
        expect(v.p[2]).toBe(z)
        expect(v.n).toEqual([0, 0, Math.sign(z)])
      }
    }
  })

  it("folds a twisted circle no more than a plain one", () => {
    const folds = (raw: Readonly<Record<string, unknown>>) => {
      const edges = new Map<string, Point[]>()
      for (const tri of run(raw).filter((tri) => tri.some((v) => Math.abs(v.n[2]) < 0.999))) {
        const [a, b, c] = tri.map((v) => v.p) as [Point, Point, Point]
        const facing = crossOf(minus(b, a), minus(c, a))
        const n: Point = facing.map((value) => value / sizeOf(facing)) as unknown as Point
        for (let at = 0; at < 3; at++) {
          const ends = [key(tri[at]!.p), key(tri[(at + 1) % 3]!.p)].sort().join("|")
          edges.set(ends, [...(edges.get(ends) ?? []), n])
        }
      }
      const angles = [...edges.values()]
        .filter((pair) => pair.length === 2)
        .map(([a, b]) => (Math.acos(Math.min(1, dotOf(a!, b!))) * 180) / Math.PI)
        .sort((a, b) => a - b)
      return angles[Math.floor(angles.length / 2)]!
    }
    const plain = folds({
      kind: "loft",
      segments: 64,
      sections: [
        [0, 3, 3],
        [2, 3, 3],
      ],
    })
    const twisted = folds({
      kind: "loft",
      segments: 64,
      sections: [
        [0, 3, 3, 0, 0, 0],
        [2, 3, 3, 0, 0, 90],
      ],
    })
    expect(twisted).toBeLessThanOrEqual(plain + 1e-9)
    const oval = folds({
      kind: "loft",
      segments: 64,
      sections: [
        [0, 3, 2, 0, 0, 0],
        [2, 3, 2, 0, 0, 90],
      ],
    })
    expect(oval).toBeLessThan(2 * plain)
  })

  it("points every side normal out of its own face, even on a thin twisted rim", () => {
    for (const sections of [
      [
        [0, 10, 10, 0, 0, 0],
        [0.5, 10, 10, 0, 0, 30],
      ],
      [
        [0, 4, 2, 0, 0, 0],
        [0.5, 4, 2, 0, 0, 30],
      ],
      [
        [0, 40, 40, 0, 0, 0],
        [0.02, 40, 40, 0, 0, 90],
      ],
      [
        [0, 3, 0.05, 0, 0, 0],
        [0.01, 3, 0.05, 0, 0, 90],
      ],
    ]) {
      const triangles = run({ kind: "loft", segments: 128, sections })
      expectClosed(triangles)
      for (const [a, b, c] of triangles) {
        const facing = crossOf(minus(b.p, a.p), minus(c.p, a.p))
        for (const v of [a, b, c]) expect(dotOf(facing, v.n)).toBeGreaterThan(0)
      }
    }
    const rim = run({
      kind: "loft",
      segments: 48,
      sections: [
        [0, 10, 10, 0, 0, 0],
        [0.5, 10, 10, 0, 0, 30],
      ],
    })
    for (const v of sideNormals(rim)) expect(dotOf(v.n, [v.p[0] / 10, v.p[1] / 10, 0])).toBeGreaterThan(0.999)
  })

  it("curves between sections when smooth, still passing through each one", () => {
    const sections = [0, 1, 2, 3, 4, 5, 6].map((at) => [at * 10, 10 + 8 * Math.sin((at * Math.PI) / 6), 9])
    const shape = { kind: "loft", segments: 32, sections }
    const [plain, smooth] = [run(shape), run({ ...shape, smooth: true })]
    expectClosed(smooth)
    expect(run({ ...shape, smooth: false })).toEqual(plain)
    const widest = (triangles: readonly Triangle[]) => {
      const rows = new Map<number, number>()
      for (const { p } of triangles.flat()) rows.set(p[2], Math.max(rows.get(p[2]) ?? 0, p[0]))
      return [...rows].toSorted(([a], [b]) => a - b)
    }
    const rows = widest(smooth)
    expect(rows.length).toBeGreaterThan(300)
    for (const [z, rx] of sections) {
      const near = rows.reduce((best, row) => (Math.abs(row[0] - z!) < Math.abs(best[0] - z!) ? row : best))
      expect(near[1]).toBeCloseTo(rx!, 6)
    }
    const bends = (all: readonly (readonly [number, number])[]) =>
      all.slice(2).map(([z, rx], at) => {
        const [[za, a], [zb, b]] = [all[at]!, all[at + 1]!]
        return Math.abs(Math.atan2(rx - b, z - zb) - Math.atan2(b - a, zb - za))
      })
    expect(Math.max(...bends(rows))).toBeLessThan(Math.max(...bends(widest(plain))) / 10)
    expect(Math.max(...rows.map(([, rx]) => rx))).toBeCloseTo(18, 6)
  })

  it("keeps a straight smooth loft straight", () => {
    const shape = {
      kind: "loft",
      segments: 32,
      sections: [
        [0, 4, 4],
        [10, 4, 4],
        [12, 6, 6],
      ],
      smooth: true,
    }
    expect(
      run(shape)
        .flat()
        .every(({ p }) => p[2] > 10 || Math.abs(Math.hypot(p[0], p[1]) - 4) < 1e-9 || p[2] === 0),
    ).toBe(true)
  })

  it("refuses broken profiles with clear words", () => {
    const refuse = (raw: Readonly<Record<string, unknown>>, words: RegExp) =>
      expect(() => run({ kind: "loft", ...raw })).toThrow(words)
    refuse({ sections: [[0, 1, 1]] }, /sections as a list of 2 to 64/)
    refuse({ sections: Array.from({ length: 65 }, (_, at) => [at, 1, 1]) }, /2 to 64/)
    refuse({ sections: "tall" }, /sections as a list/)
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1],
        ],
        smooth: "yes",
      },
      /loft smooth is true or false/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1],
        ],
      },
      /section 2 as \[z, rx, ry\]/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1, 0],
        ],
      },
      /section 2 as/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, "1"],
        ],
      },
      /each number of loft section 2/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, Number.NaN],
        ],
      },
      /each number/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 9000],
        ],
      },
      /from -5000 to 5000/,
    )
    refuse(
      {
        sections: [
          [0, 0, 1],
          [1, 1, 1],
        ],
      },
      /section 1 needs rx and ry of at least 0.01/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, -1],
        ],
      },
      /section 2 needs rx and ry/,
    )
    refuse(
      {
        sections: [
          [1, 1, 1],
          [1, 1, 1],
        ],
      },
      /z rising .* section 2/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [2, 1, 1],
          [1, 1, 1],
        ],
      },
      /section 3 does not/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1, 0, 0, 91],
        ],
      },
      /sections 1 and 2 twist apart by more than 90/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1],
        ],
        power: 1,
      },
      /power as a number from 2 \(ellipse\) to 8/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1],
        ],
        power: 9,
      },
      /power/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1],
        ],
        power: "4",
      },
      /power/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1],
        ],
        segments: 4,
      },
      /segments/,
    )
    refuse(
      {
        sections: Array.from({ length: 64 }, (_, at) => [at, 1, 1, 0, 0, at % 2 === 0 ? 0 : 90]),
        segments: 128,
      },
      /more than 60000: use fewer segments, fewer sections or less twist/,
    )
    refuse(
      {
        sections: [
          [0, 1, 1],
          [1, 1, 1],
        ],
        height: 2,
      },
      /not height/,
    )
  })
})
