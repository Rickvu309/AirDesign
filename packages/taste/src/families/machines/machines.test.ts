import { expect, it } from "vitest"
import { pathLimit, pathSegments } from "@airdesign/doom"
import { placed } from "../shapes/index.js"
import { shapes } from "./index.js"

const asked = [
  "mech-standing",
  "mech-kneeling",
  "mech-damaged",
  "mech-torso",
  "mech-leg",
  "cockpit",
  "thrusters",
  "power-armour",
  "train-carriage",
  "city-bus",
  "delivery-truck",
  "motorbike",
  "cyclo",
  "bicycle-chain",
  "gear",
  "crane",
  "forklift",
  "drone",
  "satellite-dish",
  "pipe-junction",
  "control-panel",
  "server-rack",
  "jet-fighter",
  "helicopter",
]

it("offers at least twenty-five machines, the asked ones among them", () => {
  expect(Object.keys(shapes).length).toBeGreaterThanOrEqual(25)
  expect(Object.keys(shapes)).toEqual(expect.arrayContaining(asked))
})

it("anchors each machine at its centre, so a size fits the larger side", () => {
  const bus = placed(shapes, { kind: "city-bus", at: [500, 300], size: 400 })
  if ("note" in bus) throw new Error(bus.note)
  const xs = bus.strokes.flatMap(({ d }) => pathSegments(d, true).flatMap((s) => (s.kind === "close" ? [] : [s.to.x])))
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(299)
  expect(Math.max(...xs)).toBeLessThanOrEqual(701)
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(380)
})

for (const [kind, shape] of Object.entries(shapes)) {
  it(kind + " stays in its box, refuses bad values by name and changes with every setting", () => {
    expect(shape.category).toBe("machines")
    expect(shape.about.length).toBeLessThanOrEqual(80)
    const [w, h] = shape.box
    const defaults = Object.fromEntries(Object.entries(shape.params).map(([name, p]) => [name, p.default]))
    const original = shape.draw(defaults)
    expect(shape.draw(defaults)).toEqual(original)
    expect(original.length).toBeGreaterThanOrEqual(18)
    expect(Object.keys(shape.params).length).toBeGreaterThanOrEqual(2)
    for (const [name, p] of Object.entries(shape.params)) {
      expect(["kind", "at", "size", "turn", "flip"]).not.toContain(name)
      const invalid = p.kind === "number" ? p.max + 1 : p.kind === "flag" ? "yes" : "unknown"
      expect(placed(shapes, { kind, at: [0, 0], size: 100, [name]: invalid })).toMatchObject({ field: name })
      const values = p.kind === "choice" ? p.values : p.kind === "flag" ? [false, true] : [p.min, p.max]
      for (const value of values) {
        const strokes = shape.draw({ ...defaults, [name]: value })
        if (value !== p.default) expect(strokes, name + " " + String(value)).not.toEqual(original)
        for (const { d } of strokes) {
          expect(d).toMatch(/^M[-\d. MLQCZ]+$/)
          const segments = pathSegments(d, true)
          expect(segments.length).toBeGreaterThan(1)
          expect(
            segments.reduce((n, s) => n + (s.kind === "cubic" ? 48 : s.kind === "close" ? 1 : 16), 0),
          ).toBeLessThanOrEqual(pathLimit)
          for (const s of segments)
            if (s.kind !== "close")
              for (const point of s.kind === "cubic" ? [s.c1, s.to, s.c2] : [s.to]) {
                expect(Math.abs(point.x), kind + " " + name + " " + d.slice(0, 60)).toBeLessThanOrEqual(w / 2 + 0.01)
                expect(Math.abs(point.y), kind + " " + name + " " + d.slice(0, 60)).toBeLessThanOrEqual(h / 2 + 0.01)
              }
        }
      }
    }
  })
}
