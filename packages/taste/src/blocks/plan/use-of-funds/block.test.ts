import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const raise = (count: number, over: object = {}) => ({
  raiseAmount: count * 1000,
  allocations: Array.from({ length: count }, (_, at) => [`Use ${String(at + 1)}`, 1000]),
  ...over,
})
const noted = (code: string, said: string) => ({
  notes: [{ field: "allocations", code, note: expect.stringContaining(said) }],
  problems: [],
})

describe("the use of funds", () => {
  it("notes more than six uses, counting the unallocated rest, and draws them with no two neighbours alike", () => {
    expect(drawnNotes("use-of-funds", raise(6))).toMatchObject({ notes: [], problems: [] })
    for (const count of [7, 8, 12, 13]) {
      expect(drawnNotes("use-of-funds", raise(count))).toMatchObject(noted("block-count", `${String(count)} uses`))
      const chart = drawn("use-of-funds", raise(count))
      const fills = Array.from({ length: count }, (_, at) => chart.fill(`Slice: Use ${String(at + 1)}`))
      expect(
        fills.every((fill, at) => !doom.sameValue(fill, fills[(at + 1) % count])),
        String(count),
      ).toBe(true)
    }
    expect(drawnNotes("use-of-funds", raise(6, { raiseAmount: 9000 }))).toMatchObject(noted("block-count", "7 uses"))
  })

  it("lists more than six uses when a slice is too thin for the donut", () => {
    const thin = raise(8, { raiseAmount: 1_007_000 })
    const allocations = [["Main plant", 1_000_000], ...thin.allocations.slice(1)]
    expect(drawnNotes("use-of-funds", { ...thin, allocations })).toMatchObject(noted("block-count", "8 uses"))
  })

  it("notes a valuation term and draws it", () => {
    expect(drawnNotes("use-of-funds", { heading: "Seed raise at a $10M valuation" })).toMatchObject(
      noted("block-form", "valuation"),
    )
  })

  it("refuses no use, one use for everything, uses past the raise and an unknown currency", () => {
    expect(refusal("use-of-funds", { allocations: [] })).toMatchObject({ field: "allocations" })
    expect(refusal("use-of-funds", raise(1))).toMatchObject({ field: "allocations" })
    expect(refusal("use-of-funds", raise(3, { raiseAmount: 2000 })).message).toContain("exceed the raise")
    expect(refusal("use-of-funds", { currency: "XYZW" })).toMatchObject({ field: "currency" })
  })
})
