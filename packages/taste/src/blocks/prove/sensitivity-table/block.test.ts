import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const table = (rows: number, columns: number) => ({
  rowValues: Array.from({ length: rows }, (_, at) => 5 + at),
  columnValues: Array.from({ length: columns }, (_, at) => 1 + at / 2),
  outcomes: Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, col) => 40 + row * 3 - col)),
  baseRow: null,
  baseColumn: null,
})

describe("the sensitivity table block", () => {
  it("notes an axis of one value or more than seven and draws every result", () => {
    expect(notesOf(() => drawn("sensitivity-table", {}))).toEqual([])
  })

  for (const [rows, columns, field, said] of [
    [1, 5, "rowValues", "this one has 1"],
    [5, 1, "columnValues", "this one has 1"],
    [8, 5, "rowValues", "8 values are more than the 7"],
    [5, 8, "columnValues", "8 values are more than the 7"],
  ] as const)
    it(`notes an axis of one value or more than seven and draws every result: ${String(said)}`, () => {
      let drawing: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (drawing = drawn("sensitivity-table", table(rows, columns))))).toEqual([
        { field, code: "block-count", note: expect.stringContaining(said) },
      ])
      const { rowValues, columnValues } = table(rows, columns)
      expect(drawing!.has(`Outcome: ${String(rowValues.at(-1))} / ${String(columnValues.at(-1))}`)).toBe(true)
      expect(drawing!.problems(), said).toEqual([])
    })

  it("refuses a table taller than the slide, an axis out of order and a missing row of results", () => {
    for (const [rows, columns] of [
      [14, 5],
      [5, 16],
    ] as const)
      expect(refusal("sensitivity-table", table(rows, columns))).toMatchObject({ field: "box" })
    expect(refusal("sensitivity-table", { ...table(2, 2), rowValues: [6, 5] }).message).toMatch(/strictly increasing/)
    expect(refusal("sensitivity-table", { ...table(2, 2), rowValues: [] }).message).toMatch(/strictly increasing/)
    expect(refusal("sensitivity-table", { ...table(3, 2), rowValues: [5, 6] }).message).toMatch(/one result per/)
  })
})
