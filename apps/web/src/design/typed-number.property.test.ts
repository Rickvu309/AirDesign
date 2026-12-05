import fc from "fast-check"
import { expect, it } from "vitest"
import type { Desc, NumberUnit } from "./control-desc"
import { clampedOf, shownInUnit, storedOf } from "./typed-number"

const scale: Readonly<Record<NumberUnit, number>> = {
  emu: 12_700,
  angle: 60_000,
  fraction: 1_000,
  "hundredth-point": 100,
  count: 1,
}

const ranged = fc
  .tuple(
    fc.constantFrom<Exclude<NumberUnit, "angle">>("emu", "fraction", "hundredth-point", "count"),
    fc.integer({ min: -2_000, max: 2_000 }),
    fc.integer({ min: 0, max: 4_000 }),
  )
  .map(([unit, low, span]): Desc & { kind: "number" } => ({
    kind: "number",
    unit,
    min: low * scale[unit],
    max: (low + span) * scale[unit],
  }))
const angle: Desc & { kind: "number" } = { kind: "number", unit: "angle", min: 0, max: 21_599_999 }
const desc = fc.oneof(ranged, fc.constant(angle))
const typed = fc.oneof(fc.double({ min: -1e7, max: 1e7, noNaN: true }), fc.integer({ min: -5_000, max: 5_000 }))

it("keeps any typed number as a stored value inside the field's range, the same on a second commit", () => {
  fc.assert(
    fc.property(desc, typed, (field, value) => {
      const stored = clampedOf(field, value)
      expect(stored).not.toBeNull()
      expect(stored!).toBeGreaterThanOrEqual(field.min)
      expect(stored!).toBeLessThanOrEqual(field.max)
      expect(Object.is(stored, -0)).toBe(false)
      if (field.unit === "count") expect(Number.isInteger(stored)).toBe(true)
      expect(clampedOf(field, stored! / scale[field.unit])).toBe(stored)
      const shown = shownInUnit(field.unit, stored!)
      const again = storedOf(field, shown)
      if (again !== null) expect(String(shownInUnit(field.unit, again))).toBe(String(shown))
    }),
    { numRuns: 400 },
  )
})

it("drops only what is not a number", () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])
    expect(clampedOf(angle, value)).toBeNull()
})
