import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const areas = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ name: `Area ${String(at + 1)}`, current: "1", target: "1" }))
const levels = (count: number) => Array.from({ length: count }, (_, at) => `Stage ${String(at + 1)}`)

describe("the maturity assessment", () => {
  it("notes one capability, one level and a sixth level, and draws them", () => {
    expect(pastLimit("maturity-assessment", { areas: areas(7) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("maturity-assessment", { areas: areas(1) })).toEqual({
      notes: [expect.stringMatching(/^areas block-count: 1 capability makes a thin/)],
      problems: [],
    })
    expect(pastLimit("maturity-assessment", { levels: levels(1), areas: areas(2) })).toEqual({
      notes: [expect.stringMatching(/^levels block-count: 1 level leaves no ladder/)],
      problems: [],
    })
    expect(pastLimit("maturity-assessment", { levels: levels(6), areas: areas(2) })).toEqual({
      notes: [expect.stringMatching(/^levels block-count: 6 levels are more than the 5/)],
      problems: [],
    })
    expect(pastLimit("maturity-assessment", { levels: levels(10), areas: areas(2) })).toEqual({
      notes: [expect.stringMatching(/^levels block-count: 10 levels/)],
      problems: [],
    })
  })

  it("refuses a ladder with no level, a status that names no level, and more capabilities than the body holds", () => {
    expect(refusal("maturity-assessment", { levels: [] }).field).toBe("levels")
    expect(refusal("maturity-assessment", { areas: [{ name: "A", current: "9", target: "1" }] }).field).toBe("areas")
    expect(refusal("maturity-assessment", { areas: areas(10) }).field).toBe("box")
  })
})
