import { describe, expect, it } from "vitest"
import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { readStudio } from "./studio-scene.js"

type Shape = Readonly<Record<string, unknown>>

const plate = { kind: "box", size: [40, 30, 6], bevel: 0 }
const drill = (x: number, y: number, radius = 2) => ({
  kind: "cylinder",
  radius,
  height: 10,
  at: [x, y, 0],
  bevel: 0,
})

function solid(shape: Shape) {
  const flat = trianglesOf(shape, meshBudget.triangles)
  const corners: number[][] = []
  for (let at = 0; at < flat.length; at += meshBudget.vertex) corners.push([...flat.subarray(at, at + 6)])
  return corners
}

const key = (p: readonly number[]) =>
  p
    .slice(0, 3)
    .map((v) => Math.round(v * 1e4))
    .join(",")

function openEdges(corners: readonly number[][]) {
  const edges = new Map<string, number>()
  for (let at = 0; at < corners.length; at += 3)
    for (let side = 0; side < 3; side++) {
      const from = key(corners[at + side]!)
      const to = key(corners[at + ((side + 1) % 3)]!)
      if (from === to) continue
      edges.set(`${from}>${to}`, (edges.get(`${from}>${to}`) ?? 0) + 1)
    }
  let open = 0
  for (const [edge, count] of edges) {
    const [from, to] = edge.split(">")
    open += Math.abs(count - (edges.get(`${to!}>${from!}`) ?? 0))
  }
  return open
}

function volume(corners: readonly number[][]) {
  let sum = 0
  for (let at = 0; at < corners.length; at += 3) {
    const [a, b, c] = [corners[at]!, corners[at + 1]!, corners[at + 2]!]
    sum +=
      a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) -
      a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) +
      a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)
  }
  return sum / 6
}

function inward(corners: readonly number[][]) {
  let wrong = 0
  for (let at = 0; at < corners.length; at += 3) {
    const [a, b, c] = [corners[at]!, corners[at + 1]!, corners[at + 2]!]
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!]
    const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
    const given = [0, 1, 2].map((axis) => a[3 + axis]! + b[3 + axis]! + c[3 + axis]!)
    if (Math.hypot(n[0]!, n[1]!, n[2]!) > 1e-9 && n[0]! * given[0]! + n[1]! * given[1]! + n[2]! * given[2]! < 0) wrong++
  }
  return wrong
}

const prism = (radius: number, height: number, segments = 48) =>
  0.5 * segments * radius * radius * Math.sin((2 * Math.PI) / segments) * height

function expectSolid(shape: Shape, expected: number) {
  const corners = solid(shape)
  expect(openEdges(corners)).toBe(0)
  expect(inward(corners)).toBe(0)
  expect(volume(corners)).toBeCloseTo(expected, 3)
  return corners
}

describe("boolean studio shapes", () => {
  it("drills a closed hole through a plate", () => {
    expectSolid({ kind: "boolean", op: "subtract", shapes: [plate, drill(0, 0)] }, 40 * 30 * 6 - prism(2, 6))
  })

  it("keeps both ends of a fine bore open on a large face", () => {
    const sheet = { kind: "box", size: [100, 100, 2], bevel: 0 }
    const bore = { ...drill(0, 0, 0.1), segments: 16 }
    expectSolid({ kind: "boolean", op: "subtract", shapes: [sheet, bore] }, 20000 - prism(0.1, 2, 16))
  })

  it("keeps the small facets where an angled drill crosses a curved wall", () => {
    const sleeve = { kind: "cylinder", radius: 10, height: 40, bore: 7, segments: 16, bevel: 0 }
    const cutter = { ...drill(0, 0), height: 50, segments: 16, at: [0, 0, 3], rotate: [57, 0, 11] }
    const corners = solid({ kind: "boolean", op: "subtract", shapes: [sleeve, cutter] })
    expect(openEdges(corners)).toBe(0)
    expect(inward(corners)).toBe(0)
  })

  it("joins collinear seams when a sphere cuts a low-resolution sphere", () => {
    const sphere = { kind: "sphere", radius: 10, segments: 12 }
    const cutter = { ...sphere, radius: 8, at: [7, 1, 6] }
    const corners = solid({ kind: "boolean", op: "subtract", shapes: [sphere, cutter] })
    expect(openEdges(corners)).toBe(0)
    expect(inward(corners)).toBe(0)
  })

  it("limits the combined work of small results even with warm caches", () => {
    const parts = Array.from({ length: 6 }, (_, index) => ({
      name: "Cut " + String(index),
      material: "Steel",
      shape: {
        kind: "boolean",
        op: "intersect",
        shapes: [
          { kind: "sphere", radius: 10 + index, segments: 40 },
          { kind: "box", size: [1, 1, 1], bevel: 0 },
        ],
      },
    }))
    const studio = { materials: [{ name: "Steel", finish: "steel" }] }
    for (const part of parts) expect(readStudio({ studio, parts: [part] }).faces.length).toBeGreaterThan(0)
    expect(() => readStudio({ studio, parts })).toThrow(/too much work.*fewer segments/)
  })

  it("cuts a pocket whose floor and rim share planes with the plate", () => {
    const pocket = { kind: "box", size: [10, 8, 3], at: [0, 0, 1.5], bevel: 0 }
    expectSolid({ kind: "boolean", op: "subtract", shapes: [plate, pocket] }, 40 * 30 * 6 - 10 * 8 * 3)
  })

  it("cross drills a turned shaft with a rotated cutter", () => {
    const shaft = { kind: "cylinder", radius: 5, height: 30, bevel: 0 }
    const cross = { kind: "cylinder", radius: 1.5, height: 20, rotate: [90, 0, 0], at: [0, 0, 6], bevel: 0 }
    const whole = volume(solid(shaft))
    const corners = solid({ kind: "boolean", op: "subtract", shapes: [shaft, cross] })
    expect(openEdges(corners)).toBe(0)
    expect(inward(corners)).toBe(0)
    expect(volume(corners)).toBeLessThan(whole - prism(1.5, 9))
    expect(volume(corners)).toBeGreaterThan(whole - prism(1.5, 10))
  })

  it("keeps the base whole when a cutter misses it", () => {
    const corners = expectSolid({ kind: "boolean", op: "subtract", shapes: [plate, drill(100, 0)] }, 40 * 30 * 6)
    expect(corners.length).toBe(solid(plate).length)
  })

  it("refuses a cutter that removes everything and names the fix", () => {
    const block = { kind: "box", size: [100, 100, 100], bevel: 0 }
    expect(() =>
      trianglesOf({ kind: "boolean", op: "subtract", shapes: [plate, block] }, meshBudget.triangles),
    ).toThrow(/boolean leaves nothing.*smaller cutter/)
  })

  it("joins and intersects solids", () => {
    const a = { kind: "box", size: [10, 10, 10], bevel: 0 }
    const b = { kind: "box", size: [10, 10, 10], at: [5, 5, 5], bevel: 0 }
    expectSolid({ kind: "boolean", op: "union", shapes: [a, b] }, 2000 - 125)
    expectSolid({ kind: "boolean", op: "intersect", shapes: [a, b] }, 125)
  })

  it("nests booleans with their own scale", () => {
    const holed = {
      kind: "boolean",
      op: "subtract",
      shapes: [{ kind: "box", size: [10, 10, 10], bevel: 0 }, drill(0, 0, 1)],
    }
    const cube = { kind: "box", size: [4, 4, 4], scale: [2, 2, 1], bevel: 0 }
    expectSolid({ kind: "boolean", op: "intersect", shapes: [holed, cube] }, 8 * 8 * 4 - prism(1, 4))
  })

  it("drills 30 holes in one plate", () => {
    const holes = Array.from({ length: 30 }, (_, at) => ({
      ...drill(-17.5 + (at % 6) * 7, -10 + Math.floor(at / 6) * 5, 1.2),
      segments: 24,
    }))
    expectSolid({ kind: "boolean", op: "subtract", shapes: [plate, ...holes] }, 40 * 30 * 6 - 30 * prism(1.2, 6, 24))
  })

  it("refuses a boolean past its work budget and names the fix", () => {
    const ball = (radius: number, at: readonly number[]) => ({ kind: "sphere", radius, segments: 64, at })
    expect(() =>
      trianglesOf(
        { kind: "boolean", op: "subtract", shapes: [ball(10, [0, 0, 0]), ball(8, [6, 3, 2])] },
        meshBudget.triangles,
      ),
    ).toThrow(/too much work: give its shapes fewer segments/)
  })

  it.each([
    [{ kind: "boolean", op: "cut", shapes: [plate, plate] }, /op is subtract, union or intersect/],
    [{ kind: "boolean", op: "subtract", shapes: [plate] }, /shapes as a list of 2 to/],
    [{ kind: "boolean", op: "subtract", shapes: [plate, { ...drill(0, 0), turn: 3 }] }, /not turn/],
    [{ kind: "boolean", op: "subtract", shapes: [plate, { ...drill(0, 0), at: [0, 0] }] }, /shape's at as \[x, y, z\]/],
  ])("refuses %j with a fix", (shape, message) => {
    expect(() => trianglesOf(shape, meshBudget.triangles)).toThrow(message)
  })

  it("refuses booleans nested too deep", () => {
    let shape: Shape = plate
    for (let depth = 0; depth < 6; depth++) shape = { kind: "boolean", op: "union", shapes: [shape, drill(depth, 0)] }
    expect(() => trianglesOf(shape, meshBudget.triangles)).toThrow(/nest booleans at most/)
  })

  it("draws a machined part in a studio scene", () => {
    const scene = readStudio({
      studio: { materials: [{ name: "Steel", finish: "steel" }] },
      parts: [
        {
          name: "Bracket",
          material: "Steel",
          shape: { kind: "boolean", op: "subtract", shapes: [plate, drill(0, 0)] },
        },
      ],
    })
    expect(scene.faces.length).toBeGreaterThan(0)
  })
})
