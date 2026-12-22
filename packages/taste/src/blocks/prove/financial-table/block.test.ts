import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const noted = (props: object) => {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("financial-table", props)))
  return { notes, chart: chart! }
}

const statement = (periods: number, lines: number) => ({
  title: "",
  subtitle: "",
  periods: Array.from({ length: periods }, (_, at) => `FY${String(at + 10)}`),
  lines: Array.from({ length: lines }, (_, at) => ({
    label: `Line ${String(at + 1)}`,
    role: "line",
    values: Array.from({ length: periods }, (_, period) => period + at),
  })),
})

describe("the financial table", () => {
  it("notes more than six periods or twelve lines, draws what fits and refuses the rest by size", () => {
    expect(noted({}).notes).toEqual([])
    const wide = noted(statement(7, 4))
    expect(wide.notes).toEqual([
      { field: "periods", code: "block-count", note: expect.stringContaining("7 periods are more than the 6") },
    ])
    expect(wide.chart.problems()).toEqual([])
    expect(refusal("financial-table", statement(12, 4))).toMatchObject({ field: "box" })
    expect(refusal("financial-table", statement(3, 24))).toMatchObject({
      field: "box",
      message: expect.stringMatching(/needs \d+ px of height/),
    })
  })

  for (const count of [13, 14])
    it(`notes more than six periods or twelve lines, draws what fits and refuses the rest by size: ${String(count)}`, () => {
      const long = noted(statement(3, count))
      expect(long.notes).toEqual([
        { field: "lines", code: "block-count", note: expect.stringContaining(`${String(count)} lines are more`) },
      ])
      expect(long.chart.problems(), String(count)).toEqual([])
    })

  it("refuses no lines, a line that misses a period and decimals that would round a figure", () => {
    expect(refusal("financial-table", { lines: [] })).toMatchObject({ field: "lines" })
    const { lines } = statement(2, 1)
    expect(refusal("financial-table", { lines }).message).toMatch(/one value per period/)
    expect(refusal("financial-table", { decimals: 0 })).toMatchObject({ field: "decimals" })
  })
})
