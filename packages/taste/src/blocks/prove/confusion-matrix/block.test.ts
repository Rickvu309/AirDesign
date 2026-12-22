import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("confusion-matrix", props)))
  return { notes, problems: chart!.problems() }
}

const matrix = (count: number) => ({
  classes: Array.from({ length: count }, (_, at) => `Class ${String(at + 1)}`),
  counts: Array.from({ length: count }, (_, at) =>
    Array.from({ length: count }, (_, k) => (at === k ? 1780 + at : (at * k * 7) % 60)),
  ),
})

describe("the confusion matrix block", () => {
  it("draws up to five classes with no note", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
    expect(noted(matrix(5))).toEqual({ notes: [], problems: [] })
  })

  it("refuses twelve classes by its box", () => {
    expect(refusal("confusion-matrix", matrix(12)).field).toBe("box")
  })

  for (const count of [6, 8])
    it(`notes more than five classes and draws them in lower rows: ${String(count)}`, () => {
      expect(noted(matrix(count))).toEqual({
        notes: [
          {
            field: "classes",
            code: "block-count",
            note: expect.stringContaining(`${String(count)} classes are more than the 5`),
          },
        ],
        problems: [],
      })
    })
})
