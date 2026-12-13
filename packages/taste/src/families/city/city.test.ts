import { expect, it } from "vitest"
import { placed } from "../shapes/index.js"
import { shapes } from "./index.js"

it("offers the sixteen street and building details", () => {
  expect(Object.keys(shapes).length).toBeGreaterThanOrEqual(16)
})

for (const [kind, shape] of Object.entries(shapes)) {
  it(`keeps ${kind} inside its box and draws every setting reproducibly`, () => {
    const values = Object.fromEntries(Object.entries(shape.params).map(([name, p]) => [name, p.default]))
    const original = shape.draw(values)
    const [w, h] = shape.box
    for (const [name, p] of Object.entries(shape.params)) {
      const request = { kind, at: [50, 50], size: 100 }
      const invalid = p.kind === "number" ? p.max + 1 : p.kind === "flag" ? "yes" : "unknown"
      expect(placed(shapes, { ...request, [name]: invalid })).toMatchObject({ field: name })
      const choices =
        p.kind === "choice"
          ? p.values
          : p.kind === "flag"
            ? [false, true]
            : name === "seed"
              ? [p.min, 1309, p.max]
              : [p.min, p.max]
      for (const value of choices) {
        const inputs = { ...values, [name]: value }
        const strokes = shape.draw(inputs)
        expect(strokes).toEqual(shape.draw(inputs))
        if (value !== p.default) expect(strokes, name).not.toEqual(original)
        for (const { d } of strokes) {
          expect(d).toMatch(/^M[-.0-9 MLQCZ]+$/)
          const points = d.match(/-?[\d.]+/g)!.map(Number)
          expect(
            points.every((n, i) => Math.abs(n) <= (i % 2 ? h : w) / 2),
            d,
          ).toBe(true)
        }
      }
    }
  })
}
