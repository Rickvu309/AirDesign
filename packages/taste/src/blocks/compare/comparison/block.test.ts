import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const options = (count: number) => ({
  options: Array.from({ length: count }, (_, at) => ({
    heading: `Option ${String(at + 1)}`,
    points: "Takes 5 months",
  })),
  focus: "",
})

describe("the comparison", () => {
  it("notes one option and a fourth, and draws them", () => {
    expect(pastLimit("comparison", options(3))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("comparison", options(1))).toEqual({
      notes: [expect.stringMatching(/^options block-count: 1 option leaves nothing/)],
      problems: [],
    })
    expect(pastLimit("comparison", options(4))).toEqual({
      notes: [expect.stringMatching(/^options block-count: 4 options are more than the 3/)],
      problems: [],
    })
    expect(pastLimit("comparison", options(5))).toEqual({
      notes: [expect.stringMatching(/^options block-count: 5 options/)],
      problems: [],
    })
  })

  it("refuses versus without two options", () => {
    expect(refusal("comparison", { ...options(3), variant: "versus" }).message).toMatch(/versus needs two options/)
  })
})
