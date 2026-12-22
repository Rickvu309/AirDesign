import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const noted = (props: object) => {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("forest-plot", props)))
  return { notes, chart: chart! }
}

const trials = (count: number, long = 0) => ({
  pooled: null,
  studies: Array.from({ length: count }, (_, at) => [
    at < long ? `Study ${String(at + 1)} of the northern region programme` : `Study ${String(at + 1)}`,
    [0.8, 0.6, 1.1, 10 + at],
  ]),
})

describe("the forest plot", () => {
  it("notes one study or more than ten rows, and keeps every row on its own line", () => {
    expect(noted({}).notes).toEqual([])
    const one = noted(trials(1))
    expect(one.notes).toEqual([
      { field: "studies", code: "block-count", note: expect.stringContaining("nothing to compare") },
    ])
    expect(one.chart.problems()).toEqual([])
    expect(refusal("forest-plot", trials(20))).toMatchObject({
      field: "box",
      message: expect.stringMatching(/needs \d+ px of height/),
    })
  })

  for (const count of [11, 13, 15])
    it(`notes one study or more than ten rows, and keeps every row on its own line: ${String(count)}`, () => {
      const { notes, chart } = noted(trials(count))
      expect(notes).toEqual([
        { field: "studies", code: "block-count", note: expect.stringContaining(`${String(count)} rows`) },
      ])
      expect(chart.problems(), String(count)).toEqual([])
      for (let at = 2; at <= count; at += 1) {
        const above = chart.at(`Study: Study ${String(at - 1)}`)
        const below = chart.at(`Study: Study ${String(at)}`)
        expect(below.y - above.y, String(count)).toBeGreaterThan(above.h * 0.85)
      }
    })

  it("draws four long names, and refuses by size when long names need more lines than the slide holds", () => {
    expect(noted(trials(5, 4)).chart.problems()).toEqual([])
    expect(refusal("forest-plot", trials(8, 8))).toMatchObject({ field: "box" })
  })

  it("refuses no estimable study, a weight of zero and a pooled result with no method", () => {
    expect(refusal("forest-plot", { studies: [], pooled: null })).toMatchObject({ field: "studies" })
    expect(refusal("forest-plot", { studies: [["A", null]], pooled: null })).toMatchObject({ field: "studies" })
    expect(refusal("forest-plot", { studies: [["A", [1, 0.5, 2, 0]]], pooled: null }).message).toMatch(/weight/)
    expect(refusal("forest-plot", { ...trials(3), pooled: [0.8, 0.7, 0.9] })).toMatchObject({ field: "pooledMethod" })
    expect(refusal("forest-plot", { ...trials(3), pooledMethod: "Fixed" })).toMatchObject({ field: "pooledMethod" })
  })
})
