import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { insurerContexts, insurerRelationships } from "./sample.js"
import { deck, laidBlock } from "../../../testing/laid-block.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const contexts = insurerContexts.slice(0, 2)
const pair = (relationship: object) => ({ contexts, relationships: [relationship] })

describe("context-map", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the insurer map in ${id} at ${format.name} without a problem`, () => {
        const { problems, names, texts } = laidBlock("context-map", {}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names).toContain("Near tag: Policy to Claims")
        expect(Math.min(...texts.flat().map(({ size }) => size))).toBeGreaterThanOrEqual(24)
      })

  it("tags the anticorruption layer at the downstream end and draws symmetric links bare", () => {
    const { names, boxes } = laidBlock("context-map", {})
    const policy = boxes.get("Policy")!
    const claims = boxes.get("Claims")!
    const downstream = boxes.get("Far tag: Policy to Claims")!
    expect(downstream.x + downstream.w).toBeLessThanOrEqual(claims.x)
    expect(downstream.x).toBeGreaterThan(policy.x + policy.w + (claims.x - policy.x - policy.w) / 2)
    expect(names).toContain("Pattern: Pricing and Policy")
    expect(names.some((name) => name.endsWith("tag: Pricing and Policy"))).toBe(false)
  })

  it("keeps the relationship channels inside the measured 227-419 px gap", () => {
    const { boxes } = laidBlock("context-map", {})
    const policy = boxes.get("Policy")!
    const across = boxes.get("Claims")!.x - policy.x - policy.w
    const down = boxes.get("Billing")!.y - policy.y - policy.h
    for (const gap of [across, down]) {
      expect(gap).toBeGreaterThanOrEqual(227)
      expect(gap).toBeLessThanOrEqual(419)
    }
  })

  it("draws two contexts and the most a slide holds", () => {
    expect(laidBlock("context-map", pair({ between: ["Pricing", "Policy"], pattern: "SK" })).problems).toEqual([])
    const relationships = [
      ...insurerRelationships,
      { upstream: "Customer", downstream: "Pricing", pattern: "customer-supplier", downstreamPattern: "CF" },
    ]
    expect(laidBlock("context-map", { relationships }).problems).toEqual([])
  })

  it.each([
    [{ links: [{ from: "Claims", to: "Billing" }] }, "use system-landscape or dependency-map"],
    [{ contexts }, "give each relationship its DDD pattern"],
    [pair({ upstream: "Pricing", downstream: "Policy" }), "give every relationship a DDD pattern"],
    [pair({ upstream: "Pricing", downstream: "Policy", pattern: "related" }), "use one of customer-supplier"],
    [pair({ between: ["Pricing", "Policy"], pattern: "customer-supplier" }), "name its upstream"],
    [pair({ upstream: "Pricing", downstream: "Policy", pattern: "partnership" }), "is symmetric"],
    [
      pair({
        upstream: "Pricing",
        downstream: "Policy",
        pattern: "upstream-downstream",
        upstreamPatterns: ["ACL"],
      }),
      "belongs to the downstream side",
    ],
    [
      {
        relationships: [
          ...insurerRelationships,
          { upstream: "Pricing", downstream: "Claims", pattern: "customer-supplier" },
        ],
      },
      "side-by-side contexts",
    ],
  ])("refuses %j", (props, note) => {
    expect(() => block("context-map", props, deck)).toThrow(note)
  })
})

it("notes more than six contexts and draws up to eight in two rows", () => {
  const chain = (count: number) => {
    const all = Array.from({ length: count }, (_, at) => ({ name: `Context ${String(at + 1)}`, does: "Does work" }))
    return {
      contexts: all,
      relationships: all.slice(1).map(({ name }, at) => ({
        upstream: all[at]!.name,
        downstream: name,
        pattern: "customer-supplier",
      })),
    }
  }
  expect(notedDraw("context-map", {}).notes).toEqual([])
  const eight = notedDraw("context-map", chain(8))
  expect(eight).toMatchObject({ refused: undefined, problems: [] })
  expect(eight.notes).toEqual([{ field: "contexts", code: "block-count", note: expect.stringContaining("8 contexts") }])
  expect(notedDraw("context-map", chain(9)).refused).toContain("places up to 8 contexts")
})
