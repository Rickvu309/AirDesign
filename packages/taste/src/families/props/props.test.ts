import { describe, expect, it } from "vitest"
import { placed, type Stroke } from "../shapes/index.js"
import { shapes } from "./index.js"

const named = [
  "katana",
  "katana-sheath",
  "western-sword",
  "umbrella-open",
  "umbrella-closed",
  "school-bag",
  "backpack",
  "phone",
  "book",
  "notebook",
  "pen",
  "cup",
  "mug",
  "rice-bowl",
  "chopsticks",
  "teapot",
  "lantern",
  "bicycle",
  "scooter",
  "car",
  "bus-stop-sign",
  "vending-machine",
  "school-desk",
  "school-chair",
  "guitar",
  "camera",
  "letter",
  "gift-box",
  "banh-chung",
]

function bounds(strokes: readonly Stroke[]) {
  const xs: number[] = [],
    ys: number[] = []
  for (const { d } of strokes) {
    const numbers = d.match(/-?\d{1,7}(?:\.\d{1,7})?/g)!.map(Number)
    numbers.forEach((n, i) => (i % 2 ? ys : xs).push(n))
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

const holds = (stroke: Stroke) => {
  const box = bounds([stroke])
  return stroke.fill !== undefined && box.left <= 0 && box.right >= 0 && box.top <= 0 && box.bottom >= 0
}

it("offers every prop the pages asked for, in the props category", () => {
  expect(Object.keys(shapes)).toEqual(expect.arrayContaining(named))
  expect(Object.keys(shapes).length).toBeGreaterThanOrEqual(25)
  for (const shape of Object.values(shapes)) expect(shape.category).toBe("props")
})

it("puts the hand on the hilt, so turning a sword swings it about the grip", () => {
  const level = placed(shapes, { kind: "katana", at: [300, 200], size: 220 })
  const swung = placed(shapes, { kind: "katana", at: [300, 200], size: 220, turn: 90 })
  if ("note" in level || "note" in swung) throw new Error("refused")
  const hilt = level.strokes.find((s) => s.name === "Wrap")!
  const turned = swung.strokes.find((s) => s.name === "Wrap")!
  const a = bounds([hilt]),
    b = bounds([turned])
  expect(a.top).toBeLessThan(200)
  expect(a.bottom).toBeGreaterThan(200)
  expect(b.left).toBeLessThan(300)
  expect(b.right).toBeGreaterThan(300)
  expect(bounds(level.strokes).top).toBeLessThan(60)
})

for (const [kind, shape] of Object.entries(shapes)) {
  describe(kind, () => {
    const entries = Object.entries(shape.params)
    const defaults = Object.fromEntries(entries.map(([key, p]) => [key, p.default]))
    it("names no parameter after a placement key", () => {
      for (const key of ["kind", "at", "size", "turn", "flip"]) expect(Object.keys(shape.params)).not.toContain(key)
    })
    it("says where its grip is in one short line", () => {
      expect(shape.about).toMatch(/grip/)
      expect(shape.about.length).toBeLessThanOrEqual(80)
    })
    it("holds its grip on the object for every setting", () => {
      for (const [key, p] of entries) {
        const values = p.kind === "number" ? [p.min, p.max] : p.kind === "choice" ? p.values : [true, false]
        for (const value of values) {
          const strokes = shape.draw({ ...defaults, [key]: value })
          expect(strokes.some(holds), key + " " + String(value)).toBe(true)
          const box = bounds(strokes)
          expect(box.right - box.left, key).toBeLessThanOrEqual(shape.box[0] + 0.5)
          expect(box.bottom - box.top, key).toBeLessThanOrEqual(shape.box[1] + 0.5)
          for (const { d } of strokes) expect(d).toMatch(/^M[-\d. MLQCZ]+$/)
        }
      }
    })
    it("refuses each bad setting by name and changes the drawing for each good one", () => {
      const original = shape.draw(defaults)
      expect(shape.draw(defaults)).toEqual(original)
      expect(entries.length).toBeGreaterThanOrEqual(2)
      for (const [key, p] of entries) {
        const invalid = p.kind === "number" ? p.max + 1 : p.kind === "flag" ? "yes" : "unknown"
        expect(placed(shapes, { kind, at: [0, 0], size: 100, [key]: invalid })).toMatchObject({ field: key })
        const values = p.kind === "number" ? [p.min, p.max] : p.kind === "choice" ? p.values : [!p.default]
        for (const value of values)
          if (value !== p.default) expect(shape.draw({ ...defaults, [key]: value }), key).not.toEqual(original)
      }
    })
  })
}
