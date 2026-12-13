import { describe, expect, it } from "vitest"
import { placed } from "../shapes/index.js"
import { shapes } from "./index.js"

const at = { at: [120, 80], size: 42, turn: -17, flip: true }

it("keeps the collar and pleat attached when they flare or stretch", () => {
  for (const kind of ["collar-edge", "pleat-edge"])
    for (const direction of [-1, 1]) {
      const drawing = placed(shapes, { ...at, kind, direction, length: 1.45, tension: 0 })
      if ("note" in drawing) throw new Error(drawing.note)
      expect(drawing.strokes[0]?.d).toMatch(/^M120 80[LC]/)
    }
})

it("leaves the fabric visible behind the seven folds and joint creases", () => {
  for (const type of [
    "pipe",
    "zigzag",
    "spiral",
    "half-lock",
    "diaper",
    "drop",
    "inert",
    "elbow",
    "knee",
    "tension",
    "gather",
    "bunch",
  ]) {
    const drawing = placed(shapes, { ...at, kind: "fold-" + type })
    if ("note" in drawing) throw new Error(drawing.note)
    expect(drawing.strokes.map((s) => s.fill)).toEqual(["tone", "ink", "shade"])
  }
})

for (const [kind, shape] of Object.entries(shapes)) {
  describe(kind, () => {
    const entries = Object.entries(shape.params)
    const defaults = Object.fromEntries(entries.map(([key, p]) => [key, p.default]))
    it("refuses each bad setting by name", () => {
      for (const [key, p] of entries) {
        const invalid = p.kind === "number" ? p.max + 1 : "unknown"
        expect(placed(shapes, { ...at, kind, [key]: invalid })).toMatchObject({ field: key })
      }
    })
    it("changes the artwork for each control", () => {
      const original = shape.draw(defaults)
      for (const [key, p] of entries) {
        const values = p.kind === "number" ? [p.min, p.max] : p.kind === "choice" ? p.values : [!p.default]
        for (const value of values)
          if (value !== p.default) expect(shape.draw({ ...defaults, [key]: value }), key).not.toEqual(original)
      }
    })
    it("keeps combined extremes compact and repeatable", () => {
      for (const end of ["min", "max"] as const) {
        const params = Object.fromEntries(entries.map(([key, p]) => [key, p.kind === "number" ? p[end] : p.default]))
        const request = { ...at, kind, ...params }
        const drawing = placed(shapes, request)
        if ("note" in drawing) throw new Error(drawing.note)
        expect(placed(shapes, request)).toEqual(drawing)
        for (const { d } of drawing.strokes) {
          expect(d).toMatch(/^M[MLCZ0-9. -]+$/)
          expect(d).not.toMatch(/\.\d{3}/)
          expect(d.length).toBeLessThan(4000)
        }
      }
    })
  })
}

it("varies the spread of pipe folds at the hem by at least a tenth of their width", () => {
  const pipe = shapes["fold-pipe"]!
  const widths = [0, 1, 2, 3].map((seed) => {
    const strokes = pipe.draw({ seed, length: 1, material: "cotton", tension: 0.5, direction: 0 })
    const hem = strokes.flatMap(({ d }) =>
      Array.from(d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g))
        .filter((pair) => Number(pair[2]) > 75)
        .map((pair) => Number(pair[1])),
    )
    return Math.max(...hem) - Math.min(...hem)
  })
  expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(pipe.box[0] / 10)
})
