import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const noted = (props: object) => {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("pictogram", props)))
  return { notes, chart: chart! }
}

const clinics = (denominator: number, count: number) => ({
  denominator,
  groups: Array.from({ length: count }, (_, at) => [`Clinic ${String(at + 1)}`, [5 + at]]),
})

describe("the pictogram", () => {
  it("notes more than a hundred marks, and draws one mark for each unit", () => {
    expect(noted({}).notes).toEqual([])
    expect(refusal("pictogram", clinics(200, 2))).toMatchObject({ field: "box" })
  })

  for (const [denominator, count] of [
    [101, 1],
    [240, 1],
    [101, 2],
  ] as const)
    it(`notes more than a hundred marks, and draws one mark for each unit: ${String(denominator)}`, () => {
      const { notes, chart } = noted(clinics(denominator, count))
      expect(notes).toEqual([
        { field: "denominator", code: "block-count", note: expect.stringContaining(`${String(denominator)} marks`) },
      ])
      expect(chart.has(`Unit: Remaining ${String(denominator)}`)).toBe(true)
      expect(chart.problems(), String(denominator)).toEqual([])
    })

  it("notes a third population, draws it, and refuses by width what the slide cannot hold", () => {
    const { notes, chart } = noted(clinics(100, 3))
    expect(notes).toEqual([
      { field: "groups", code: "block-count", note: expect.stringContaining("3 populations are more than the 2") },
    ])
    expect(chart.has("Population: Clinic 3")).toBe(true)
    expect(chart.problems()).toEqual([])
    expect(refusal("pictogram", clinics(20, 4))).toMatchObject({ field: "box" })
  })

  it("refuses a denominator that is no whole population and a count past it", () => {
    expect(refusal("pictogram", { denominator: 1 })).toMatchObject({ field: "denominator" })
    expect(refusal("pictogram", { denominator: null })).toMatchObject({ field: "denominator" })
    expect(refusal("pictogram", { denominator: 10, groups: [["Clinic", [11]]] })).toMatchObject({ field: "groups" })
  })
})
