import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

const refusal = (props: object) => {
  const { theme } = styles[0]!
  try {
    block("scenario-comparison", props, { theme, size: formats[0]!.size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`scenario-comparison drew ${JSON.stringify(props)}`)
}

const cases = ["Downside", "Base case", "Upside"]

describe("the scenario comparison", () => {
  it("draws every case at one size, its figures on one row, with no case singled out", () => {
    const sample = drawn("scenario-comparison", {})
    expect(new Set(cases.map((key) => Math.round(sample.at(`Card: ${key}`).w))).size).toBe(1)
    expect(new Set(cases.map((key) => sample.at(`Figure in ${key}`).y)).size).toBe(1)
    expect(cases.map((key) => doom.propOf(sample.node(`Card: ${key}`)!, "strokes"))).toEqual([[], [], []])
  })

  it("writes Not modelled in an empty figure's slot and keeps the measure under it", () => {
    const sample = drawn("scenario-comparison", {
      cases: [
        { name: "Downside", figure: "$31m", likelihood: "" },
        { name: "Upside", figure: "", likelihood: "" },
      ],
      assumptions: [["Volume falls 3% a year", "Volume grows 5% a year"]],
    })
    expect(sample.has("Likelihood")).toBe(false)
    expect(sample.text("Figure").chars).toBe("Not modelled")
    expect(sample.at("Measure").y).toBeGreaterThan(sample.at("Figure").y)
  })

  it("refuses a likelihood on some cases only, and an assumption without one text per case", () => {
    expect(
      refusal({
        cases: [
          { name: "Downside", figure: "$31m", likelihood: "" },
          { name: "Base case", figure: "$48m", likelihood: "50% likely" },
        ],
        assumptions: [["Flat", "Up"]],
      }).message,
    ).toMatch(/every case, in the same format, or to none/)
    expect(refusal({ assumptions: [["Flat", "Up"]] }).message).toMatch(/one text per case/)
    expect(refusal({ assumptions: [] }).field).toBe("assumptions")
  })
})
