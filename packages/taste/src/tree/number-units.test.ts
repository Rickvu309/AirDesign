import { expect, it } from "vitest"
import { joinNumberUnits, numberUnitPairs } from "./number-units.js"

it("joins numbers to units and currency prefixes without shifting text offsets", () => {
  const source = "(19 kW), 3.2 pts, 25 min, $4.1M, $ 4.1 M, EUR 60, 12 %, and −1,200.5 kg"
  const joined = joinNumberUnits(source)
  expect(joined).toBe(
    "(19\u00a0kW), 3.2\u00a0pts, 25\u00a0min, $4.1M, $\u00a04.1\u00a0M, EUR\u00a060, 12\u00a0%, and −1,200.5\u00a0kg",
  )
  expect(joined).toHaveLength(source.length)
  expect(joinNumberUnits(joined)).toBe(joined)
})

it("keeps spacing in ordinary prose, numbered keys and explicit new lines", () => {
  const source = "Q3 results: 12 apples, 1  B, 2\nkg, 19 known cases, 2025 year-end valuation"
  expect(joinNumberUnits(source)).toBe(source)
})

it("finds both seams of a compact currency amount", () => {
  expect(Array.from(numberUnitPairs("$4.1M"))).toEqual([
    { text: "4.1M", from: 4, to: 4 },
    { text: "$4.1", from: 1, to: 1 },
  ])
})
