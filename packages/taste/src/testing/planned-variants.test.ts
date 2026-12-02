import { expect, it } from "vitest"
import { variantsOf } from "./samples.js"

const planned: readonly (readonly [string, string])[] = [
  ["kpi", "row"],
  ["bar", "grouped"],
  ["bar", "stacked"],
  ["column", "grouped"],
  ["stacked-column", "100%"],
  ["pie", "donut"],
  ["process-flow", "chevron"],
  ["comparison", "versus"],
  ["list", "number"],
]

const unbuilt = [
  ["kpi", "row"],
  ["bar", "grouped"],
  ["bar", "stacked"],
  ["column", "grouped"],
  ["stacked-column", "100%"],
  ["process-flow", "chevron"],
  ["comparison", "versus"],
]

it("declares every planned variant outside the shrinking list of unbuilt variants", () => {
  expect(planned.filter(([block, variant]) => !variantsOf(block).includes(variant))).toEqual(unbuilt)
})
