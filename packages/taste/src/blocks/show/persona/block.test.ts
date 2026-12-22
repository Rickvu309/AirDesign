import { describe, expect, it } from "vitest"

import { drawnWith, noted } from "../../../testing/noted.js"
import { refusal } from "../../../testing/refusal.js"

const needs = (count: number) => Array.from({ length: count }, (_, at) => `See which bay is free ${String(at + 1)}`)

describe("the persona", () => {
  it("notes more than three goals or frustrations and sets the two lists side by side", () => {
    expect(noted("persona", { goals: needs(3), frustrations: needs(3) })).toEqual(drawnWith())
    expect(noted("persona", { goals: needs(4) })).toEqual(
      drawnWith(["goals", "block-count", "findings-and-implications"]),
    )
    expect(noted("persona", { goals: needs(8), frustrations: needs(8) })).toEqual(
      drawnWith(["goals", "block-count", "8 goals"], ["frustrations", "block-count", "8 frustrations"]),
    )
  })

  it("refuses an empty list and lists taller than the body", () => {
    expect(refusal("persona", { goals: [] })).toMatchObject({ field: "goals" })
    expect(refusal("persona", { goals: needs(16) }).field).toBe("box")
  })
})
