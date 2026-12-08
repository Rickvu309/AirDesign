import { describe, expect, it } from "vitest"
import { fisherExact, holm, rankSum, rateDifference, shift } from "./stats.ts"

describe("the tests trial uses", () => {
  it("gives Fisher's exact two-sided p for a pass rate", () => {
    expect(fisherExact(5, 5, 0, 5)).toBeCloseTo(0.007937, 6)
    expect(fisherExact(5, 5, 3, 5)).toBeCloseTo(0.444444, 6)
    expect(fisherExact(3, 10, 3, 10)).toBe(1)
    expect(fisherExact(1, 12, 9, 12)).toBeCloseTo(0.002759, 6)
  })

  it("gives the Newcombe interval for a difference in rates", () => {
    const found = rateDifference(48, 80, 56, 70)
    expect(found.estimate).toBeCloseTo(0.2, 6)
    expect(found.low).toBeCloseTo(0.0524, 4)
    expect(found.high).toBeCloseTo(0.3339, 4)
  })

  it("gives the exact rank-sum p, with ties", () => {
    expect(rankSum([1, 2, 3, 4, 5], [6, 7, 8, 9, 10])).toBeCloseTo(2 / 252, 9)
    expect(rankSum([1, 2, 3, 4, 5], [1, 2, 3, 4, 5])).toBe(1)
    expect(rankSum([1, 3, 5, 7, 9], [2, 4, 6, 8, 10])).toBeCloseTo(0.690476, 6)
    expect(rankSum([5, 5, 5, 6, 6], [6, 6, 7, 7, 7])).toBeCloseTo(0.047619, 6)
  })

  it("gives the Hodges-Lehmann shift with its distribution-free interval", () => {
    expect(shift([1, 2, 3, 4, 5], [6, 7, 8, 9, 10])).toEqual({ estimate: 5, low: 2, high: 8 })
    expect(shift([1, 2, 3], [4, 5, 6])).toEqual({ estimate: 3, low: -Infinity, high: Infinity })
  })

  it("adjusts p-values by Holm's method", () => {
    const adjusted = holm([0.01, 0.04, 0.03])
    expect(adjusted[0]).toBeCloseTo(0.03, 9)
    expect(adjusted[1]).toBeCloseTo(0.06, 9)
    expect(adjusted[2]).toBeCloseTo(0.06, 9)
  })
})
