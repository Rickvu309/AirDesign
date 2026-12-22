import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const rows = (count: number) => Array.from({ length: count }, (_, at) => [`Depot ${String(at + 1)}`, 20 + at, 25])

describe("the gap analysis", () => {
  it("notes a seventh row and draws it", () => {
    expect(pastLimit("gap-analysis", { rows: rows(6) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("gap-analysis", { title: "", subtitle: "", rows: rows(7) })).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 7 rows are more than the 6/)],
      problems: [],
    })
  })

  it("refuses values below zero and rows whose labels would run into each other", () => {
    expect(refusal("gap-analysis", { rows: [["North", -2, 4]] }).message).toMatch(/nonnegative/)
    expect(refusal("gap-analysis", { rows: rows(9) }).field).toBe("box")
  })
})
