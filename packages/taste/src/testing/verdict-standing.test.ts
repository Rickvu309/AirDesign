import { expect, it } from "vitest"

import { verdictStandingFault } from "./verdict-standing.js"

const pair = "wide/agenda-clinical.png/agenda-item-count"

it("passes at the ceiling and below it, and fails above it", () => {
  expect(verdictStandingFault({ failing: 12, ceiling: 12, provisional: [], final: false })).toBeUndefined()
  expect(verdictStandingFault({ failing: 9, ceiling: 12, provisional: [], final: false })).toBeUndefined()
  expect(verdictStandingFault({ failing: 13, ceiling: 12, provisional: [], final: false })).toMatch(
    /13 failing verdict pairs, above the ceiling of 12/,
  )
})

it("does not fail the ceiling for provisional pairs", () => {
  expect(verdictStandingFault({ failing: 0, ceiling: 0, provisional: [pair], final: false })).toBeUndefined()
})

it("final mode fails with any failing pair", () => {
  expect(verdictStandingFault({ failing: 1, ceiling: 12, provisional: [], final: true })).toMatch(
    /1 failing verdict pair/,
  )
})

it("final mode fails with any provisional pair and names it", () => {
  const fault = verdictStandingFault({ failing: 0, ceiling: 12, provisional: [pair], final: true })
  expect(fault).toMatch(/1 provisional verdict pair/)
  expect(fault).toContain(pair)
})

it("final mode passes with none", () => {
  expect(verdictStandingFault({ failing: 0, ceiling: 12, provisional: [], final: true })).toBeUndefined()
})
