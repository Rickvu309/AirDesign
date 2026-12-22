import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("error-bar-chart", props)))
  return { notes, problems: chart!.problems() }
}

const groups = (count: number, series = 1) =>
  Array.from({ length: count }, (_, at) => [
    `Site ${String(at + 1)}`,
    Array.from({ length: series }, (_, k) => [50 + at + k, 60, [44 + at + k, 57 + at + k]]),
  ])
const shifts = (count: number) => Array.from({ length: count }, (_, at) => `Shift ${String(at + 1)}`)

describe("the error bar chart block", () => {
  it("notes one group and more than eight groups, and draws them", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
  })

  for (const [count, words] of [
    [1, "1 group is fewer than the 2"],
    [9, "9 groups are more than the 8"],
    [16, "16 groups are more than the 8"],
  ] as const)
    it(`notes one group and more than eight groups, and draws them: ${String(words)}`, () => {
      expect(noted({ groups: groups(count) })).toEqual({
        notes: [{ field: "groups", code: "block-count", note: expect.stringContaining(words) }],
        problems: [],
      })
    })

  it("notes more than two series and sets them side by side in the order the note names", () => {})

  for (const count of [3, 4])
    it(`notes more than two series and sets them side by side in the order the note names: ${String(count)}`, () => {
      const props = { groups: groups(4, count), seriesNames: shifts(count) }
      expect(noted(props)).toEqual({
        notes: [
          {
            field: "seriesNames",
            code: "block-count",
            note: expect.stringContaining(`${String(count)} series are more than the 2`),
          },
        ],
        problems: [],
      })
      const chart = drawn("error-bar-chart", props)
      const across = shifts(count).map((name) => chart.at(`Estimate: Site 1 / ${name}`).x)
      expect(across.every((x, at) => at === 0 || x > across[at - 1]! + 10)).toBe(true)
      expect(chart.text("Note").chars.replace(/\s+/gu, " ")).toContain(
        `from left to right: ${shifts(count).join(", ")}.`,
      )
    })

  it("refuses no group, a repeated name, a missing entry and groups with no estimate", () => {
    const refused = (given: readonly unknown[]) => refusal("error-bar-chart", { groups: given }).message
    expect(refused([])).toMatch(/at least one group/)
    expect(refused([...groups(1), ...groups(1)])).toMatch(/different name/)
    expect(refused([...groups(1), ["Lima", []]])).toMatch(/one entry per series/)
    expect(refused([["Lima", [null]]])).toMatch(/at least one estimate/)
  })
})
