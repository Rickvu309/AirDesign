import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const pairs = (count: number, reason = "A cause") =>
  Array.from({ length: count }, (_, at) => ({ myth: `Myth ${String(at + 1)}`, fact: "The true thing", reason }))

describe("myth and fact", () => {
  it("flags the myth side and sets each fact beside its myth at the same size, read last", () => {
    const sample = drawn("myth-and-fact", {
      pairs: [{ myth: "Antibiotics clear up flu", fact: "Antibiotics do nothing for flu", reason: "Flu is a virus" }],
    })
    expect(sample.text("Myth").chars).toBe("Antibiotics clear up flu")
    expect(sample.at("Header").y).toBeLessThan(sample.at("Pair: Antibiotics clear up flu").y)
    expect(sample.at("Fact").x).toBeGreaterThan(sample.at("Myth").x)
    expect(sample.text("Words").spans[0]?.size).toBe(sample.text("Reason").spans[0]?.size)
  })

  it("refuses a myth with no fact and more pairs than the body holds", () => {
    expect(refusal("myth-and-fact", { pairs: [{ myth: "Flu is a cold", fact: "", reason: "" }] }).message).toMatch(
      /without its correction/,
    )
    expect(refusal("myth-and-fact", { pairs: pairs(12) }).field).toBe("box")
  })

  it("notes a fact with no reason and a sixth pair, and draws them", () => {
    expect(pastLimit("myth-and-fact", { pairs: pairs(5) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("myth-and-fact", { pairs: pairs(2, "") })).toEqual({
      notes: [expect.stringMatching(/^pairs block-form: pair 1 gives no reason/)],
      problems: [],
    })
    expect(pastLimit("myth-and-fact", { pairs: pairs(6) })).toEqual({
      notes: [expect.stringMatching(/^pairs block-count: 6 pairs are more than the 5/)],
      problems: [],
    })
  })

  it("leaves no empty line where a fact has no reason", () => {
    expect(drawn("myth-and-fact", { pairs: pairs(1, "") }).has("Reason")).toBe(false)
  })
})
