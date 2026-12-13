import { placed } from "../shapes/index.js"
import { pathSegments, pathLimit } from "@airdesign/doom"
import { expect, it } from "vitest"
import { shapes } from "./index.js"

for (const [kind, shape] of Object.entries(shapes)) {
  it(kind + " refuses values outside its drawing range", () => {
    const ask = { kind, at: [0, 0], size: 24 }
    for (const [field, value] of Object.entries({ intensity: 1.1, direction: -2, seed: -1 })) {
      expect(placed(shapes, { ...ask, [field]: value })).toMatchObject({ field })
    }
  })
  it(kind + " draws repeatable ink inside its box", () => {
    const defaults = Object.fromEntries(Object.entries(shape.params).map(([key, p]) => [key, p.default]))
    const art = shape.draw(defaults)
    expect(art).toEqual(shape.draw(defaults))
    expect(art).not.toEqual(shape.draw({ ...defaults, seed: 42 }))
    expect(art).not.toEqual(shape.draw({ ...defaults, intensity: 1 }))
    expect(art).not.toEqual(shape.draw({ ...defaults, direction: 1 }))
    for (const seed of [0, 2, 19, 9999]) {
      for (const intensity of [0, 1]) {
        for (const direction of [-1, 0, 1]) {
          const strokes = shape.draw({ ...defaults, intensity, direction, seed })
          expect(strokes.length).toBeGreaterThan(0)
          for (const { d, name } of strokes) {
            const segments = pathSegments(d, true)
            expect(segments.length, name).toBeGreaterThan(1)
            expect(d.length, name).toBeLessThanOrEqual(pathLimit)
            expect(d).not.toMatch(/\.\d{3}/)
            const points = segments.flatMap((s) => (s.kind === "close" ? [] : [s.to]))
            expect(Math.max(...points.map((p) => Math.abs(p.x))), name).toBeLessThanOrEqual(shape.box[0] / 2)
            expect(Math.max(...points.map((p) => Math.abs(p.y))), name).toBeLessThanOrEqual(shape.box[1] / 2)
          }
        }
      }
    }
  })
}

it("draws the highlight as a visible area of paper over existing ink", () => {
  const strokes = shapes["highlight-cut"]!.draw({ intensity: 0.5, direction: 0, seed: 0 })
  expect(strokes).toMatchObject([{ fill: "paper" }])
  const segments = pathSegments(strokes[0]!.d, true)
  expect(segments.some((s) => s.kind === "close")).toBe(true)
  expect(segments.some((s) => s.kind === "cubic")).toBe(true)
})

it.each(["flame-tongue", "foam-fleck", "snowflake", "ember"])("%s varies its ink details across seeds", (kind) => {
  const draw = (seed: number) => shapes[kind]!.draw({ intensity: 0.5, direction: 0, seed })
  const details = (seed: number) => draw(seed).flatMap((s) => pathSegments(s.d, true)).length
  expect(draw(9999)).toEqual(draw(9999))
  expect(details(0)).not.toEqual(details(9999))
})
