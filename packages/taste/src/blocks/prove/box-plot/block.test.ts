import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("box-plot", props)))
  return { notes, problems: chart!.problems() }
}

const groups = (count: number, outliers: readonly number[] = []) =>
  Array.from({ length: count }, (_, at) => [`Line ${String(at + 1)}`, [9, 12, 14, 16, 21], outliers])

describe("the box plot block", () => {
  it("notes one group, more than eight groups and more than seven outliers, and draws them", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
    expect(refusal("box-plot", { groups: groups(48) }).field).toBe("box")
  })

  for (const count of [8, 16])
    it(`notes one group, more than eight groups and more than seven outliers, and draws them: ${String(count)}`, () => {
      expect(
        noted({
          groups: groups(
            3,
            Array.from({ length: count }, (_, at) => 25 + at),
          ),
        }),
      ).toEqual({
        notes: [
          {
            field: "groups",
            code: "block-count",
            note: expect.stringContaining(`Line 1 has ${String(count)} outliers, more than the 7`),
          },
        ],
        problems: [],
      })
    })

  for (const [count, words] of [
    [1, "1 group is fewer than the 2"],
    [9, "9 groups are more than the 8"],
    [12, "12 groups are more than the 8"],
  ] as const)
    it(`notes one group, more than eight groups and more than seven outliers, and draws them: ${String(words)}`, () => {
      expect(noted({ groups: groups(count) })).toEqual({
        notes: [{ field: "groups", code: "block-count", note: expect.stringContaining(words) }],
        problems: [],
      })
    })

  it("refuses no group and a repeated group name", () => {
    expect(refusal("box-plot", { groups: [] }).message).toMatch(/at least one group/)
    expect(refusal("box-plot", { groups: [...groups(1), ...groups(1)] }).message).toMatch(/different group name/)
  })
})
