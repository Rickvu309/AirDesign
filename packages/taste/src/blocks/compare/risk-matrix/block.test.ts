import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"

const spread = (count: number) =>
  Array.from({ length: count }, (_, at) => [`Risk ${String(at + 1)}`, 1 + (at % 5), 1 + (Math.floor(at / 5) % 5)])
const together = (count: number) => Array.from({ length: count }, (_, at) => [`Shared risk ${String(at + 1)}`, 4, 4])

describe("the risk matrix", () => {
  it("notes a thirteenth risk and a fourth in one cell, and draws them", () => {
    expect(pastLimit("risk-matrix", { risks: [...spread(9), ...together(3)] })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("risk-matrix", { risks: spread(13) })).toEqual({
      notes: [expect.stringMatching(/^risks block-count: 13 risks are more than the 12/)],
      problems: [],
    })
    expect(pastLimit("risk-matrix", { risks: together(4) })).toEqual({
      notes: [expect.stringMatching(/^risks block-count: 4 risks share cell 4 \/ 4/)],
      problems: [],
    })
  })

  it("lists every risk that shares a cell, two to a line", () => {
    expect(drawn("risk-matrix", { risks: together(4) }).text("Cell: 4 / 4").chars).toBe("R1 R2\nR3 R4")
  })

  it("refuses a score off the scale, and more risks than the key or a cell holds", () => {
    expect(refusal("risk-matrix", { risks: [["Fire", 6, 1]] }).message).toMatch(/1 to 5/)
    expect(refusal("risk-matrix", { risks: spread(20) }).field).toBe("box")
    expect(refusal("risk-matrix", { risks: together(8) }).field).toBe("box")
  })
})
