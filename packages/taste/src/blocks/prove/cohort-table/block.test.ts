import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("cohort-table", props)))
  return { notes, problems: chart!.problems() }
}

const month = (at: number) => `${String(2024 + Math.floor(at / 12))}-${String((at % 12) + 1).padStart(2, "0")}`
const table = (count: number, months: number, last: number) => ({
  months,
  through: month(last),
  cohorts: Array.from({ length: count }, (_, at) => ({
    start: month(at),
    size: 400 + at,
    rates: Array.from({ length: Math.min(months, last - at) }, (_, k) => 90 - k * 3),
  })),
})

describe("the cohort table block", () => {
  it("draws one cohort and the default with no note", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
    expect(noted(table(1, 8, 8))).toEqual({ notes: [], problems: [] })
  })

  it("notes more than eight cohorts and draws them", () => {
    expect(noted(table(9, 8, 10))).toEqual({
      notes: [
        { field: "cohorts", code: "block-count", note: expect.stringContaining("9 cohorts are more than the 8") },
      ],
      problems: [],
    })
  })

  it("notes more than twelve months and draws them", () => {
    expect(noted(table(6, 13, 14))).toEqual({
      notes: [
        { field: "months", code: "block-count", note: expect.stringContaining("13 months are more than the 12") },
      ],
      problems: [],
    })
  })

  it("refuses sixteen cohorts by its box", () => {
    expect(refusal("cohort-table", table(16, 8, 18)).field).toBe("box")
  })

  it("refuses twenty-two months by its box", () => {
    expect(refusal("cohort-table", table(6, 22, 24)).field).toBe("box")
  })

  it("refuses no cohort, two cohorts from one month and a rate past 100", () => {
    const [first] = table(1, 8, 8).cohorts
    expect(refusal("cohort-table", { cohorts: [] }).message).toMatch(/at least one cohort/)
    expect(refusal("cohort-table", { ...table(1, 8, 8), cohorts: [first, first] }).message).toMatch(/same month/)
    expect(
      refusal("cohort-table", {
        ...table(1, 8, 8),
        cohorts: [{ ...first, rates: [101, 1, 1, 1, 1, 1, 1, 1] }],
      }).message,
    ).toMatch(/between 0 and 100/)
  })
})
