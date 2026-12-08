import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"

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

  it("refuses a myth with no fact and a fact with no reason", () => {
    expect(refusal("myth-and-fact", { pairs: [{ myth: "Flu is a cold", fact: "", reason: "" }] }).message).toMatch(
      /without its correction/,
    )
    expect(
      refusal("myth-and-fact", { pairs: [{ myth: "Flu is a cold", fact: "Flu is serious", reason: "" }] }).message,
    ).toMatch(/gives no reason/)
  })
})
