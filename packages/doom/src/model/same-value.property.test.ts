import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { sameValue } from "./changing-writes.js"

const reordered = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(reordered)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(
    Object.entries(value)
      .reverse()
      .map(([key, inner]) => [key, reordered(inner)]),
  )
}

const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
  )
}

const asText = (one: unknown, two: unknown) => new Set([one, two].map((each) => JSON.stringify(each))).size === 1

describe("sameValue", () => {
  it("agrees with JSON text with sorted keys on every pair of JSON values", () => {
    const json = fc.jsonValue({ maxDepth: 3 })
    const pair = fc.oneof(
      fc.tuple(json, json),
      json.map((one) => [one, reordered(one)] as const),
    )
    fc.assert(
      fc.property(pair, ([one, two]) => {
        expect(sameValue(one, two)).toBe(asText(sorted(one), sorted(two)))
      }),
    )
  })

  it("reads a value as the same when only its key order moved, where JSON text reads it as different", () => {
    const value = fc.dictionary(fc.string(), fc.jsonValue({ maxDepth: 2 }), { minKeys: 2 })
    fc.assert(
      fc.property(value, (one) => {
        expect(sameValue(one, reordered(one))).toBe(true)
      }),
    )
    expect(asText({ origin: null, hand: { block: true } }, { hand: { block: true }, origin: null })).toBe(false)
  })

  it("holds NaN equal to NaN and apart from null", () => {
    expect(sameValue(Number.NaN, Number.NaN)).toBe(true)
    expect(sameValue({ w: Number.NaN }, { w: Number.NaN })).toBe(true)
    expect(sameValue(Number.NaN, null)).toBe(false)
  })

  it("compares a Date, a Map or any other non-plain object by identity", () => {
    const day = new Date(0)
    expect(sameValue(day, day)).toBe(true)
    expect(sameValue(new Date(0), new Date(1))).toBe(false)
    expect(sameValue(new Map([["a", 1]]), new Map([["a", 2]]))).toBe(false)
    expect(sameValue(Object.assign(Object.create(null) as object, { a: 1 }), { a: 1 })).toBe(true)
  })
})
