import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const vendors = (count: number, strengths = "Fast setup\nLow cost") => ({
  vendors: Array.from({ length: count }, (_, at) => ({ name: `Vendor ${String(at + 1)}`, score: "3", strengths })),
})

describe("the vendor shortlist", () => {
  it("notes one finalist, a fourth and a third strength, and draws them", () => {
    expect(pastLimit("vendor-shortlist", vendors(3))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("vendor-shortlist", vendors(1))).toEqual({
      notes: [expect.stringMatching(/^vendors block-count: 1 finalist is no shortlist/)],
      problems: [],
    })
    expect(pastLimit("vendor-shortlist", vendors(4))).toEqual({
      notes: [expect.stringMatching(/^vendors block-count: 4 finalists are more than the 3/)],
      problems: [],
    })
    expect(pastLimit("vendor-shortlist", vendors(2, "Fast\nCheap\nLocal"))).toEqual({
      notes: [
        expect.stringMatching(/^vendors\.0\.strengths block-count: 3 strengths/),
        expect.stringMatching(/^vendors\.1\.strengths block-count: 3 strengths/),
      ],
      problems: [],
    })
  })

  it("refuses a finalist with no name and a score off the scale", () => {
    expect(refusal("vendor-shortlist", { vendors: [{ score: "3" }, { name: "B" }] }).message).toMatch(
      /Name every finalist/,
    )
    expect(refusal("vendor-shortlist", { vendors: [{ name: "A", score: "9" }, { name: "B" }] }).message).toMatch(
      /0 to 4/,
    )
  })
})
