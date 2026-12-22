import { describe, expect, it } from "vitest"

import { refusal } from "../../../testing/refusal.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const lesson = (count: number) => ({
  title: "",
  subtitle: "",
  activities: Array.from({ length: count }, (_, at) => ({
    activity: `Practise step ${String(at + 1)}`,
    minutes: null,
  })),
})

describe("the lesson plan", () => {
  it("notes one activity and more than eight, and draws them", () => {
    expect(drawnNotes("lesson-plan", {})).toMatchObject({ notes: [], problems: [] })
    expect(drawnNotes("lesson-plan", lesson(8))).toMatchObject({ notes: [], problems: [] })
    for (const [count, said] of [
      [1, "One activity"],
      [9, "9 activities"],
      [10, "Split a longer lesson"],
    ] as const)
      expect(drawnNotes("lesson-plan", lesson(count)), said).toMatchObject({
        notes: [{ field: "activities", code: "block-count", note: expect.stringContaining(said) }],
        problems: [],
      })
  })

  it("refuses no activity, a session shorter than its activities and more than a slide's body holds", () => {
    expect(refusal("lesson-plan", lesson(0))).toMatchObject({ field: "activities" })
    expect(refusal("lesson-plan", { sessionMinutes: 10 })).toMatchObject({ field: "sessionMinutes" })
    expect(refusal("lesson-plan", lesson(14))).toMatchObject({ field: "box" })
  })
})
