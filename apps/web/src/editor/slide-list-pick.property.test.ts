import fc from "fast-check"
import { expect, it } from "vitest"
import { setStepOf, turnedPick, type PickAt, type SetStep } from "./slide-list/index"

const order = fc.uniqueArray(fc.constantFrom("a", "b", "c", "d", "e"), { minLength: 1, maxLength: 5 })

const pickOf = (ids: readonly string[], picked: readonly number[], current: number): PickAt => {
  const slides = picked.flatMap((index) => ids[index] ?? [])
  return {
    pick: slides.length === 0 ? null : { anchor: slides[0]!, slides: new Set(slides) },
    current: ids[current % ids.length],
  }
}

it("puts back the slides picked before a list change on its undo, and after it on its redo, until the list changes another way", () => {
  fc.assert(
    fc.property(
      order,
      order,
      fc.array(fc.nat(4), { maxLength: 3 }),
      fc.array(fc.nat(4), { maxLength: 3 }),
      fc.nat(4),
      fc.array(fc.oneof(fc.constantFrom("undo" as const, "redo" as const, "again" as const), order), {
        maxLength: 8,
      }),
      (before, after, pickedBefore, pickedAfter, current, turns) => {
        fc.pre(before.join(",") !== after.join(","))
        const undone = pickOf(before, pickedBefore, current)
        const done = pickOf(after, pickedAfter, current)
        let step: SetStep | null = setStepOf(before, after, undone, done)
        let shown = after
        for (const turn of turns) {
          const ids = turn === "undo" ? before : turn === "redo" ? after : turn === "again" ? shown : turn
          if (step === null) {
            shown = ids
            continue
          }
          const result = turnedPick(step, ids)
          const key = ids.join(",")
          if (key === shown.join(",")) expect(result.at).toBeNull()
          else if (key === before.join(",")) expect(result.at).toBe(undone)
          else if (key === after.join(",")) expect(result.at).toBe(done)
          else expect(result).toEqual({ at: null, step: null })
          step = result.step
          shown = ids
        }
      },
    ),
    { numRuns: 300 },
  )
})
