import { describe, expect, it } from "vitest"

import { drawnWith, noted } from "../../../testing/noted.js"
import { refusal } from "../../../testing/refusal.js"

describe("the annotated picture", () => {
  const notes = (count: number) =>
    Array.from({ length: count }, (_, at) => ({
      text: `Part ${String(at + 1)}`,
      x: at % 2 === 0 ? 0.2 : 0.8,
      y: (at + 1) / (count + 1),
    }))

  it("notes more than six notes and draws them, and refuses those that collide", () => {
    expect(noted("annotated-picture", { notes: notes(6) })).toEqual(drawnWith())
    for (const count of [7, 8])
      expect(noted("annotated-picture", { notes: notes(count) })).toEqual(
        drawnWith(["notes", "block-count", `${String(count)} notes`]),
      )
    expect(refusal("annotated-picture", { notes: notes(7).map((each) => ({ ...each, x: 0.5, y: 0.5 })) }).field).toBe(
      "box",
    )
  })
})
