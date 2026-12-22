import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { pastLimit } from "../../../testing/past-limit.js"

const field = (features: number, products: number) => ({
  rows: [
    ["Feature", ...Array.from({ length: products }, (_, at) => `P${String(at + 1)}`)],
    ...Array.from({ length: features }, (_, at) => [
      `Feature ${String(at + 1)}`,
      ...Array.from({ length: products }, () => "yes"),
    ]),
  ],
  focus: "",
})

describe("the feature matrix", () => {
  it("answers every cell with a mark of its own shape, a dash where the answer is not known", () => {
    const sample = drawn("feature-matrix", {
      rows: [
        ["Feature", "Ours", "Atlas", "Beacon"],
        ["Audit trail", "yes", "partly", "no"],
        ["Public API", "", "yes", "yes"],
      ],
      focus: "",
    })
    expect(sample.has("Highlight")).toBe(false)
    expect(["Key: Has", "Key: Partly", "Key: Lacks", "Key: Not known"].every((key) => sample.has(key))).toBe(true)
  })

  it("sets the focus product's column apart with one band down every row", () => {
    const sample = drawn("feature-matrix", {})
    const band = sample.at("Highlight")
    expect(band.x).toBe(sample.at("Ledger").x)
    expect(doom.propOf(sample.node("Highlight")!, "fills")).toHaveLength(1)
  })

  it("refuses a matrix with no product, a word it has no mark for, a focus that names no product, and more features than the body holds", () => {
    expect(refusal("feature-matrix", { rows: [["Feature"], ["Sync"]], focus: "" }).message).toMatch(
      /at least one product/,
    )
    expect(
      refusal("feature-matrix", {
        rows: [
          ["Feature", "A", "B", "C"],
          ["Sync", "yes", "maybe", "no"],
        ],
        focus: "",
      }).message,
    ).toMatch(/yes, partly or no/)
    expect(refusal("feature-matrix", field(16, 3)).field).toBe("box")
    expect(refusal("feature-matrix", { focus: "Zephyr" }).field).toBe("focus")
  })

  it("notes one product, two on few features, and a ninth, and draws them", () => {
    expect(pastLimit("feature-matrix", field(6, 2))).toEqual({ notes: [], problems: [] })
    expect(pastLimit("feature-matrix", field(6, 1))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 1 product leaves nothing/)],
      problems: [],
    })
    expect(pastLimit("feature-matrix", field(3, 2))).toEqual({
      notes: [expect.stringMatching(/^rows block-form: 2 products on 3 features/)],
      problems: [],
    })
    expect(pastLimit("feature-matrix", field(8, 9))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 9 products are more than the 8/)],
      problems: [],
    })
    expect(pastLimit("feature-matrix", field(8, 16))).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 16 products/)],
      problems: [],
    })
  })
})
