import { describe, expect, it } from "vitest"

import { refusal } from "../../../testing/refusal.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const steps = (count: number, label = "Open") =>
  Array.from({ length: count }, (_, at) => ({
    date: String(2027 + at),
    label: `${label} ${String(at + 1)}`,
    note: "Short note",
  }))

describe("the timeline", () => {
  it("notes one step and more than eight, and draws them", () => {
    expect(drawnNotes("timeline", { steps: steps(8) })).toMatchObject({ notes: [], problems: [] })
    for (const [count, said] of [
      [1, "One step"],
      [9, "9 steps"],
      [12, "12 steps"],
    ] as const)
      expect(drawnNotes("timeline", { steps: steps(count) }), said).toMatchObject({
        notes: [{ field: "steps", code: "block-count", note: expect.stringContaining(said) }],
        problems: [],
      })
  })

  it("refuses a focus that names no step and labels too long for their column", () => {
    expect(refusal("timeline", { focus: "Launch" })).toMatchObject({ field: "focus" })
    expect(refusal("timeline", { steps: steps(12, "Commissioning") })).toMatchObject({ field: "box" })
  })
})
