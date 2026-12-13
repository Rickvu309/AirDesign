import { expect, it } from "vitest"
import { pathLimit, pathSegments } from "@airdesign/doom"
import { placed } from "../shapes/index.js"
import { shapes } from "./index.js"

it("offers a nature collection", () => {
  expect(Object.keys(shapes).length).toBeGreaterThanOrEqual(40)
})

for (const [name, shape] of Object.entries(shapes)) {
  it(name + " refuses invalid parameters by name", () => {
    for (const [field, p] of Object.entries(shape.params)) {
      const invalid = p.kind === "number" ? p.max + 1 : "unknown"
      expect(placed(shapes, { kind: name, at: [0, 0], size: 24, [field]: invalid })).toMatchObject({ field })
    }
  })

  it(name + " draws reproducible editable paths at every extreme", () => {
    const params = Object.entries(shape.params)
    const defaults = Object.fromEntries(params.map(([key, p]) => [key, p.default]))
    const normal = shape.draw(defaults)
    expect(shape.category).toBe("nature")
    expect(shape.about.length).toBeLessThanOrEqual(80)
    expect(shape.draw(defaults)).toEqual(normal)
    if (shape.params.seed) expect(shape.draw({ ...defaults, seed: 23 })).not.toEqual(normal)
    for (const edge of ["min", "max"] as const) {
      const values = Object.fromEntries(
        params.map(([key, p]) => [
          key,
          p.kind === "flag"
            ? edge === "max"
            : p.kind === "choice"
              ? p.values[edge === "min" ? 0 : p.values.length - 1]!
              : p[edge],
        ]),
      )
      const strokes = shape.draw(values)
      expect(strokes.length).toBeGreaterThan(0)
      for (const { d } of strokes) {
        const segments = pathSegments(d, true)
        expect(segments.length).toBeGreaterThan(1)
        expect(
          segments.reduce((n, s) => n + (s.kind === "cubic" ? 48 : s.kind === "close" ? 1 : 16), 0),
        ).toBeLessThanOrEqual(pathLimit)
      }
    }
  })
}
