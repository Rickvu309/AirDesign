import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const levels = (count: number) => Array.from({ length: count }, (_, at) => `Level ${String(at + 1)}`)

describe("the trade-off scale", () => {
  it("notes a sixth named level and an eighth point, and draws them", () => {
    expect(pastLimit("trade-off-scale", { levels: levels(5) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("trade-off-scale", { levels: levels(6) })).toEqual({
      notes: [expect.stringMatching(/^levels block-count: 6 levels are more than the 5/)],
      problems: [],
    })
    expect(pastLimit("trade-off-scale", { levels: levels(12) })).toEqual({
      notes: [expect.stringMatching(/^levels block-count: 12 levels/)],
      problems: [],
    })
    expect(pastLimit("trade-off-scale", { points: 8, labels: "numbered" })).toEqual({
      notes: [expect.stringMatching(/^points block-count: 8 points are more than the 7/)],
      problems: [],
    })
  })

  it("refuses one pole and a position off the scale", () => {
    expect(refusal("trade-off-scale", { levels: ["Low"] }).field).toBe("levels")
    expect(refusal("trade-off-scale", { position: 9 }).field).toBe("position")
  })
})
