import { describe, expect, it } from "vitest"

import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { readStudio } from "./studio-scene.js"

type Shape = Readonly<Record<string, unknown>>

const build = (shape: Shape) => trianglesOf(shape, meshBudget.triangles)

function corners(shape: Shape): readonly (readonly [number, number, number])[] {
  const data = build(shape)
  return Array.from({ length: data.length / meshBudget.vertex }, (_, at) => {
    const o = at * meshBudget.vertex
    return [data[o]!, data[o + 1]!, data[o + 2]!] as const
  })
}

const sorted = (shape: Shape) =>
  corners(shape)
    .map((p) => p.map((v) => (Math.round(v * 1000) / 1000 || 0).toFixed(3)).join(","))
    .sort()
    .join(";")

const drive = {
  kind: "chain",
  pitch: 10,
  circles: [
    [0, 0, 20],
    [120, 0, 40],
  ],
}

describe("chain", () => {
  it("wraps links round two sprocket circles and the tangent runs between them", () => {
    const touch = Math.acos(-20 / 120)
    const path: (readonly [number, number])[] = []
    for (let step = 0; step <= 60; step++) {
      const t = step / 60
      for (const sign of [1, -1]) {
        const a = sign * touch
        path.push([20 * Math.cos(a) + (120 + 20 * Math.cos(a)) * t, 20 * Math.sin(a) + 20 * Math.sin(a) * t])
      }
      const front = touch + (2 * Math.PI - 2 * touch) * t
      path.push([20 * Math.cos(front), 20 * Math.sin(front)])
      const rear = -touch + 2 * touch * t
      path.push([120 + 40 * Math.cos(rear), 40 * Math.sin(rear)])
    }
    const points = [...new Map(corners(drive).map((p) => [`${p[0].toFixed(1)},${p[1].toFixed(1)}`, p])).values()]
    const nearest = (x: number, y: number, from: readonly (readonly [number, number, ...number[]])[]) => {
      let least = Infinity
      for (const [px, py] of from) least = Math.min(least, (px - x) ** 2 + (py - y) ** 2)
      return Math.sqrt(least)
    }
    expect(points.filter(([x, y]) => nearest(x, y, path) > 5)).toEqual([])
    expect(path.filter(([x, y]) => nearest(x, y, points) > 5)).toEqual([])
    const widths = corners(drive).map(([, , z]) => z)
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(9)
  })

  it("puts beads exactly one pitch apart along an open path", () => {
    const shape = {
      kind: "chain",
      link: "bead",
      pitch: 10,
      width: 4,
      points: [
        [0, 0],
        [100, 0],
      ],
    }
    const xs = corners(shape).map(([x]) => x)
    expect(Math.min(...xs)).toBeCloseTo(-2, 6)
    expect(Math.max(...xs)).toBeCloseTo(102, 6)
    const tops = corners(shape).filter(([, , z]) => z > 1.999)
    expect([...new Set(tops.map(([x]) => Math.round(x * 1000) / 1000))].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 11 }, (_, at) => at * 10),
    )
  })

  it("advances the links with phase and comes back after a whole period", () => {
    const at = (link: string, phase: number) => sorted({ ...drive, pitch: 20, segments: 8, link, phase })
    expect(at("bead", 1)).toBe(at("bead", 0))
    expect(at("bead", 0.5)).not.toBe(at("bead", 0))
    expect(at("roller", 2)).toBe(at("roller", 0))
    expect(at("roller", 1)).not.toBe(at("roller", 0))
  })

  it("draws every link shape inside the scene budget", () => {
    for (const link of ["roller", "belt", "track", "bead"]) {
      const studio = readStudio({
        studio: { materials: [{ name: "Steel", finish: "steel" }] },
        parts: [{ name: "Drive", material: "Steel", shape: { ...drive, link } }],
      })
      expect(studio.faces.length).toBeGreaterThan(0)
    }
  })

  it.each([
    [
      { kind: "chain", pitch: 10 },
      "a chain needs circles as [[x, y, radius], ...] round sprockets, or points as [[x, y], ...]",
    ],
    [
      {
        ...drive,
        points: [
          [0, 0],
          [9, 9],
        ],
      },
      "one of the two",
    ],
    [{ ...drive, closed: true }, "a chain round circles is always closed: drop closed"],
    [
      {
        ...drive,
        circles: [
          [0, 0, 20],
          [10, 0, 40],
        ],
      },
      "chain circles 1 and 2 sit inside each other: move their centres apart",
    ],
    [
      {
        ...drive,
        circles: [
          [0, 0, 5],
          [100, 0, 5],
          [50, 10, 5],
          [50, 100, 5],
        ],
      },
      "list the chain circles in order round the loop, each one on the outside of the loop",
    ],
    [
      {
        ...drive,
        circles: [
          [0, 0, 50],
          [100, -5, 5],
          [200, 0, 50],
        ],
      },
      "each one on the outside of the loop",
    ],
    [
      {
        kind: "chain",
        pitch: 10,
        points: [
          [0, 0],
          [50, 0],
        ],
        closed: true,
      },
      "a closed chain needs at least 3 points",
    ],
    [{ ...drive, pitch: 1 }, "this chain needs 432 links and holds 400: raise pitch to at least 1.08"],
    [{ ...drive, pitch: 200 }, "lower pitch to at most 107.95 so it holds 4 links"],
    [
      {
        kind: "chain",
        pitch: 0.5,
        points: [
          [0, 0],
          [1, 0],
        ],
      },
      "this chain's path is 1 long: lengthen it to at least 2",
    ],
    [{ ...drive, link: "bead", width: 0.5 }, "a chain needs width as a number from 1 to 5000"],
    [{ ...drive, pitch: 0.1 }, "a chain needs pitch as a number from 0.5 to 5000"],
    [{ ...drive, link: "cable" }, 'a chain needs link as one of "roller", "belt", "track", "bead"'],
    [{ ...drive, teeth: 15 }, "a chain takes link, pitch, circles, points, closed, width, phase, segments, not teeth"],
    [{ ...drive, phase: 2000 }, "a chain needs phase as a number from -1000 to 1000"],
    [
      {
        kind: "chain",
        pitch: 10,
        points: [
          [0, 0],
          [0, 0],
          [50, 0],
        ],
      },
      "two neighbouring points in the same place",
    ],
  ])("refuses %j and names the fix", (shape, message) => {
    expect(() => build(shape)).toThrow(message)
  })
})
