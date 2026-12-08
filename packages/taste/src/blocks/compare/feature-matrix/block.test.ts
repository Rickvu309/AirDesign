import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"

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

  it("refuses two products on few features, a ninth product, a word it has no mark for, and many ungrouped features", () => {
    expect(
      refusal("feature-matrix", {
        rows: [
          ["Feature", "A", "B"],
          ["Sync", "yes", "no"],
        ],
        focus: "",
      }).message,
    ).toMatch(/comparison block/)
    const nine = ["Feature", ...Array.from({ length: 9 }, (_, at) => `P${String(at + 1)}`)]
    expect(
      refusal("feature-matrix", { rows: [nine, ["Sync", ...nine.slice(1).map(() => "yes")]], focus: "" }).message,
    ).toMatch(/at most eight products/)
    expect(
      refusal("feature-matrix", {
        rows: [
          ["Feature", "A", "B", "C"],
          ["Sync", "yes", "maybe", "no"],
        ],
        focus: "",
      }).message,
    ).toMatch(/yes, partly or no/)
    const eleven = Array.from({ length: 11 }, (_, at) => [`Feature ${String(at + 1)}`, "yes", "no", "yes"])
    expect(refusal("feature-matrix", { rows: [["Feature", "A", "B", "C"], ...eleven], focus: "" }).message).toMatch(
      /named groups/,
    )
    expect(refusal("feature-matrix", { focus: "Zephyr" }).field).toBe("focus")
  })
})
