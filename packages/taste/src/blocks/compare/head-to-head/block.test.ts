import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const rows = (count: number) => Array.from({ length: count }, (_, at) => [`Days ${String(at + 1)}`, [at + 2, 5]])

describe("the head to head", () => {
  it("notes a single measure and draws it", () => {
    expect(pastLimit("head-to-head", { rows: rows(4) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("head-to-head", { rows: rows(1) })).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 1 measure makes a thin/)],
      problems: [],
    })
  })

  it("refuses a third rival, a value for one rival only, and more measures than the body holds", () => {
    expect(refusal("head-to-head", { rivals: ["A", "B", "C"] }).field).toBe("rivals")
    expect(refusal("head-to-head", { rows: [["Days", [2]]] }).message).toMatch(/one nonnegative value per rival/)
    expect(refusal("head-to-head", { rows: rows(10) }).field).toBe("box")
  })
})
