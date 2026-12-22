import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const inputs = (count: number) =>
  Array.from({ length: count }, (_, at) => [`Input ${String(at + 1)}`, [90, 110, 20 + at, 80 - at]])

describe("the tornado block", () => {
  it("notes one assumption or more than six and draws every one the slide holds", () => {
    expect(notesOf(() => drawn("tornado", {}))).toEqual([])
    expect(refusal("tornado", { assumptions: inputs(12) })).toMatchObject({
      field: "box",
      message: expect.stringMatching(/body holds 680 px/),
    })
  })

  for (const count of [1, 7])
    it(`notes one assumption or more than six and draws every one the slide holds: ${String(count)}`, () => {
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("tornado", { assumptions: inputs(count) })))).toEqual([
        {
          field: "assumptions",
          code: "block-count",
          note: expect.stringMatching(
            count === 1 ? /this one has 1/ : /^7 assumptions are more than the 6.*move extra assumptions to a table/,
          ),
        },
      ])
      for (const [name] of inputs(count)) expect(chart!.has(`Decrease: ${String(name)}`)).toBe(true)
      expect(chart!.problems(), String(count)).toEqual([])
    })

  it("refuses a missing base case, a row without four values and inputs out of order", () => {
    expect(refusal("tornado", { baseline: null })).toMatchObject({ field: "baseline" })
    const rows = (values: readonly number[]) => ({ assumptions: [["Price", values], ...inputs(2)] })
    expect(refusal("tornado", rows([90, 110, 20])).message).toMatch(/Price needs two input values/)
    expect(refusal("tornado", rows([110, 90, 20, 80])).message).toMatch(/lower tested input for Price/)
  })
})
