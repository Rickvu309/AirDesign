import { expect, it } from "vitest"
import { pathLimit, pathSegments } from "@airdesign/doom"
import { placed } from "../shapes/index.js"
import { shapes } from "./index.js"

const asked = [
  "cat-sit",
  "cat-walk",
  "cat-pounce",
  "cat-sleep",
  "cat-startled",
  "cat-chibi",
  "dog-sit",
  "dog-run",
  "crow",
  "sparrow",
  "pigeon",
  "koi",
  "goldfish",
  "frog",
  "butterfly",
  "yurei",
  "hitodama",
  "kitsune-mask",
  "small-robot",
  "mech-head",
  "mech-hand",
]

it("offers at least twenty-five animals and uncanny things, the asked ones among them", () => {
  expect(Object.keys(shapes).length).toBeGreaterThanOrEqual(25)
  expect(Object.keys(shapes)).toEqual(expect.arrayContaining(asked))
})

for (const [kind, shape] of Object.entries(shapes)) {
  it(kind + " stays in its box, refuses bad values by name and changes with every setting", () => {
    expect(shape.category).toBe("creatures")
    expect(shape.about.length).toBeLessThanOrEqual(80)
    const [w, h] = shape.box
    const defaults = Object.fromEntries(Object.entries(shape.params).map(([name, p]) => [name, p.default]))
    const original = shape.draw(defaults)
    expect(shape.draw(defaults)).toEqual(original)
    expect(Object.keys(shape.params).length).toBeGreaterThanOrEqual(2)
    for (const [name, p] of Object.entries(shape.params)) {
      const invalid = p.kind === "number" ? p.max + 1 : p.kind === "flag" ? "yes" : "unknown"
      expect(placed(shapes, { kind, at: [0, 0], size: 100, [name]: invalid })).toMatchObject({ field: name })
      const values = p.kind === "choice" ? p.values : p.kind === "flag" ? [false, true] : [p.min, p.max]
      for (const value of values) {
        const strokes = shape.draw({ ...defaults, [name]: value })
        if (value !== p.default) expect(strokes, name + " " + String(value)).not.toEqual(original)
        for (const { d } of strokes) {
          const segments = pathSegments(d, true)
          expect(segments.length).toBeGreaterThan(1)
          expect(
            segments.reduce((n, s) => n + (s.kind === "cubic" ? 48 : s.kind === "close" ? 1 : 16), 0),
          ).toBeLessThanOrEqual(pathLimit)
          for (const s of segments)
            if (s.kind !== "close")
              for (const point of s.kind === "cubic" ? [s.c1, s.to, s.c2] : [s.to]) {
                expect(Math.abs(point.x), d).toBeLessThanOrEqual(w / 2 + 0.01)
                expect(Math.abs(point.y), d).toBeLessThanOrEqual(h / 2 + 0.01)
              }
        }
      }
    }
  })
}
