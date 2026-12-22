import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const peers = (count: number) => ({
  peers: Array.from({ length: count }, (_, at) => [`Hub ${String(at + 1)}`, 60 + at * 2]),
  focus: "Hub 1",
})

describe("the peer strip", () => {
  it("notes one peer and a ninth, and draws them", () => {
    expect(pastLimit("peer-strip", peers(8))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("peer-strip", peers(1))).toEqual({
      notes: [expect.stringMatching(/^peers block-count: 1 peer has nothing/)],
      problems: [],
    })
    expect(pastLimit("peer-strip", peers(9))).toEqual({
      notes: [expect.stringMatching(/^peers block-count: 9 peers are more than the 8/)],
      problems: [],
    })
    expect(pastLimit("peer-strip", peers(12))).toEqual({
      notes: [expect.stringMatching(/^peers block-count: 12 peers/)],
      problems: [],
    })
  })

  it("refuses more peers than the strip can label", () => {
    expect(refusal("peer-strip", peers(20)).field).toBe("box")
  })
})
