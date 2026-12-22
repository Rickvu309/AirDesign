import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { pastLimit } from "../../../testing/past-limit.js"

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

  it("refuses an assumption without one text per case", () => {
    expect(refusal({ assumptions: [["Flat", "Up"]] }).message).toMatch(/one text per case/)
  })

  it("notes one case, a fifth, missing or many assumptions and a likelihood on some cases, and draws them", () => {
    const plan = (count: number, rows: number, likelihood = "") => ({
      cases: Array.from({ length: count }, (_, at) => ({
        name: `Case ${String(at + 1)}`,
        figure: `$${String(30 + at)}m`,
        likelihood: at === 0 ? likelihood : "",
      })),
      assumptions: Array.from({ length: rows }, () => Array.from({ length: count }, () => "Prices stay flat")),
    })
    expect(pastLimit("scenario-comparison", plan(4, 4))).toEqual({ notes: [], problems: [] })
    for (const [props, said] of [
      [plan(1, 1), /^cases block-count: 1 case leaves nothing/],
      [plan(5, 1), /^cases block-count: 5 cases are more than the 4/],
      [plan(3, 0), /^assumptions block-form: no assumptions are given/],
      [plan(3, 5), /^assumptions block-count: 5 assumptions are more than the 4/],
      [plan(3, 1, "50% likely"), /^cases block-form: some cases have a likelihood/],
    ] as const)
      expect(pastLimit("scenario-comparison", props)).toEqual({ notes: [expect.stringMatching(said)], problems: [] })
  })
})
