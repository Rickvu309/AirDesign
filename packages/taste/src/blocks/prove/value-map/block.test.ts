import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

describe("the value map block", () => {
  const rates = [
    ["TLC", 18],
    ["TLI", 30],
  ]

  it("notes fewer than three measured areas and draws them", () => {
    expect(notesOf(() => drawn("value-map", {}))).toEqual([])
  })

  for (const count of [1, 2])
    it(`notes fewer than three measured areas and draws them: ${String(count)}`, () => {
      let map: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (map = drawn("value-map", { rates: rates.slice(0, count) })))).toEqual([
        {
          field: "rates",
          code: "block-count",
          note: expect.stringMatching(
            new RegExp(`3 measured areas or more, and this one has ${String(count)}.*bar chart`),
          ),
        },
      ])
      expect(map!.problems(), String(count)).toEqual([])
    })

  it("refuses a map with no value, a raw count and a midpoint outside the values", () => {
    expect(refusal("value-map", { rates: [["TLC", null]] })).toMatchObject({ field: "rates" })
    expect(refusal("value-map", { quantity: "count" })).toMatchObject({ field: "quantity" })
    expect(refusal("value-map", { midpoint: 90 })).toMatchObject({ field: "midpoint" })
  })
})
