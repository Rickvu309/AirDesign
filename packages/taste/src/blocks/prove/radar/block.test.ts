import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const noted = (props: object) => {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("radar", props)))
  return { notes, chart: chart! }
}

const spokes = (count: number) => ({
  criteria: Array.from({ length: count }, (_, at) => `C${String(at + 1)}`),
  profiles: [["North", Array.from({ length: count }, (_, at) => 50 + (at % 5) * 8)]],
})

describe("the radar", () => {
  it("notes more than eight criteria, and draws every spoke", () => {
    expect(noted({}).notes).toEqual([])
  })

  for (const count of [9, 12])
    it(`notes more than eight criteria, and draws every spoke: ${String(count)}`, () => {
      const { notes, chart } = noted(spokes(count))
      expect(notes).toEqual([
        { field: "criteria", code: "block-count", note: expect.stringContaining(`${String(count)} criteria`) },
      ])
      expect(chart.has(`Criterion: C${String(count)}`)).toBe(true)
      expect(chart.problems(), String(count)).toEqual([])
    })

  it("refuses by size when long criterion names collide", () => {
    const { profiles } = spokes(12)
    const criteria = Array.from({ length: 12 }, (_, at) => `Referral assessment ${String(at + 1)}`)
    expect(refusal("radar", { criteria, profiles })).toMatchObject({ field: "box" })
  })

  it("refuses two criteria, a third profile and a profile with no score", () => {
    expect(refusal("radar", spokes(2))).toMatchObject({ field: "criteria" })
    const { criteria } = spokes(3)
    const scores = [1, 2, 3]
    const three = ["A", "B", "C"].map((name) => [name, scores])
    expect(refusal("radar", { criteria, profiles: three })).toMatchObject({ field: "profiles" })
    expect(refusal("radar", { criteria, profiles: [["A", [null, null, null]]] })).toMatchObject({ field: "profiles" })
  })
})
