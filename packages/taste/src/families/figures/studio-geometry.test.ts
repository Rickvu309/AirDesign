import { describe, expect, it } from "vitest"
import { triangulate } from "./mesh.js"
import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { readStudio } from "./studio-scene.js"
const shapes: readonly Readonly<Record<string, unknown>>[] = [
  { kind: "box", size: [2, 3, 4], bevel: 0.2 },
  { kind: "cylinder", radius: 3, height: 2, bore: 1, segments: 40 },
  { kind: "sphere", radius: 2, segments: 24, sweep: 270 },
  { kind: "torus", radius: 4, tube: 1, segments: 32 },
  {
    kind: "lathe",
    profile: [
      [0, 0],
      [2, 0],
      [2, 3],
      [0, 3],
    ],
    segments: 36,
  },
  { kind: "helix", radius: 2, tube: 0.2, height: 6, turns: 3, segments: 48 },
]

describe("turning a studio model", () => {
  it.each(shapes)("preserves $kind points and normals on every turn", (shape) => {
    const drawn: number[] = []
    triangulate(shape, (...vertices) => {
      for (const { p, n } of vertices) drawn.push(...p, ...n)
    })
    const actual = trianglesOf(shape, meshBudget.triangles)
    expect(actual.length).toBe(drawn.length)
    expect(actual.every((v, i) => Object.is(v, drawn[i]))).toBe(true)
    expect(trianglesOf(structuredClone(shape), meshBudget.triangles)).toBe(actual)
  })
  it("checks the scene limit on both new shapes and copies of known ones", () => {
    const part = { name: "Hub", material: "Steel", shape: { kind: "torus", radius: 5, tube: 1, segments: 64 } }
    const studio = { materials: [{ name: "Steel", finish: "steel" }] }
    const parts = [{ ...part, repeat: { count: 40, step: [12, 0, 0] } }]
    expect(() => readStudio({ studio, parts })).toThrow(/Hub.*120,000/)
    expect(readStudio({ studio, parts: [part] }).faces.length).toBeGreaterThan(0)
    expect(() => readStudio({ studio, parts })).toThrow(/Hub.*120,000/)
  })
  it("rechecks edits, including fields lost by JSON serialization", () => {
    const shape = { kind: "sphere", radius: 1 }
    const original = trianglesOf(shape, meshBudget.triangles)
    shape.radius = 2
    expect(trianglesOf(shape, meshBudget.triangles)[2]).toBe(original[2]! * 2)
    expect(() => trianglesOf({ ...shape, typo: undefined }, meshBudget.triangles)).toThrow()
  })
})
