import { describe, expect, it } from "vitest"

import { pastLimit } from "../../../testing/past-limit.js"
import { refusal } from "../../../testing/refusal.js"

const guardrails = (count: number) => Array.from({ length: count }, (_, at) => [`Guard ${String(at + 1)}`, [3, 4]])

describe("the test result", () => {
  it("notes a third guardrail and draws it", () => {
    expect(pastLimit("test-result", { guardrails: guardrails(2) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("test-result", { title: "", guardrails: guardrails(3) })).toEqual({
      notes: [expect.stringMatching(/^guardrails block-count: 3 guardrails are more than the 2/)],
      problems: [],
    })
  })

  it("refuses a guardrail without both arms and bounds that miss the effect", () => {
    expect(refusal("test-result", { guardrails: [["Refunds", [3]]] }).field).toBe("guardrails")
    expect(refusal("test-result", { interval: [5, 9] }).field).toBe("interval")
  })
})
