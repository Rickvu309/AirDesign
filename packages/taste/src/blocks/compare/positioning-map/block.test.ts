import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const players = (count: number) => ({
  items: Array.from({ length: count }, (_, at) => [`Player ${String(at + 1)}`, (at * 3) % 17, (at * 5) % 13]),
  focal: "Player 1",
})

describe("the positioning map", () => {
  it("notes fewer than four players and a twelfth, and draws them", () => {
    expect(pastLimit("positioning-map", players(11))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("positioning-map", players(1))).toEqual({
      notes: [expect.stringMatching(/^items block-count: 1 player makes a thin map/)],
      problems: [],
    })
    expect(pastLimit("positioning-map", players(3))).toEqual({
      notes: [expect.stringMatching(/^items block-count: 3 players make a thin map/)],
      problems: [],
    })
    expect(pastLimit("positioning-map", players(12))).toEqual({
      notes: [expect.stringMatching(/^items block-count: 12 players are more than the 11/)],
      problems: [],
    })
  })

  it("refuses a focal name that is no player, a map with no scores, and a key taller than the map", () => {
    expect(refusal("positioning-map", { ...players(4), focal: "Zephyr" }).field).toBe("focal")
    expect(refusal("positioning-map", { focal: "A", items: [["A", null, 2]] }).message).toMatch(/both scores/)
    expect(refusal("positioning-map", players(20)).field).toBe("box")
  })
})
