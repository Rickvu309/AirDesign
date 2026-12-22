import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const noted = (props: object) => {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("range-chart", props)))
  return { notes, chart: chart! }
}

const methods = (count: number) => ({
  title: "",
  subtitle: "",
  takeover: [],
  standalone: Array.from({ length: count }, (_, at) => [`Method ${String(at + 1)}`, [38 + at, 60 + at]]),
})

describe("the range chart", () => {
  it("notes one method or more than six, draws what fits and refuses the rest by height", () => {
    expect(noted({}).notes).toEqual([])
    expect(refusal("range-chart", methods(12))).toMatchObject({
      field: "box",
      message: expect.stringMatching(/needs \d+ px of height/),
    })
  })

  for (const [count, said] of [
    [1, "nothing to compare"],
    [7, "7 methods are more than the 6"],
    [8, "8 methods are more than the 6"],
  ] as const)
    it(`notes one method or more than six, draws what fits and refuses the rest by height: ${String(said)}`, () => {
      const { notes, chart } = noted(methods(count))
      expect(notes).toEqual([{ field: "standalone", code: "block-count", note: expect.stringContaining(said) }])
      expect(chart.problems(), said).toEqual([])
    })

  it("refuses no methods and no reference value", () => {
    expect(refusal("range-chart", methods(0))).toMatchObject({ field: "standalone" })
    expect(refusal("range-chart", { benchmark: null })).toMatchObject({ field: "benchmark" })
  })
})
