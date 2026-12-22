import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { pastLimit } from "../../../testing/past-limit.js"

const refusal = (props: object) => {
  const { theme } = styles[0]!
  try {
    block("tiers", props, { theme, size: formats[0]!.size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`tiers drew ${JSON.stringify(props)}`)
}

const levels = ["Starter", "Team", "Enterprise"]

describe("the tiers", () => {
  it("sets every price on one row, opens each later list with what it builds on, and marks only the pick", () => {
    const sample = drawn("tiers", {})
    expect(new Set(levels.map((key) => sample.at(`Price in ${key}`).y)).size).toBe(1)
    expect(sample.text("Recommended").chars).toBe("Recommended")
    expect(sample.at("Pick in Team").x).toBe(sample.at("Card: Team").x)
    expect(sample.at("Recommended").x + sample.at("Recommended").w).toBeLessThan(sample.at("Pick in Team").w)
    const outline = (key: string) => doom.propOf(sample.node(`Card: ${key}`)!, "strokes")
    expect(levels.filter((key) => outline(key)?.length !== 0)).toEqual(["Team"])
    expect(new Set(levels.map((key) => Math.round(sample.at(`Card: ${key}`).w))).size).toBe(1)
  })

  it("prints the shared unit under a priced level and leaves it off one that says Custom", () => {
    const sample = drawn("tiers", {
      pick: "",
      tiers: [
        { name: "Team", for: "Teams", price: "$8", features: "Unlimited users" },
        { name: "Enterprise", for: "Companies", price: "Custom", features: "Single sign-on" },
      ],
    })
    expect(sample.has("Pick in Team")).toBe(false)
    expect(sample.text("Includes").chars).toBe("Everything in Team, plus")
    expect(sample.has("Unit")).toBe(true)
  })

  it("refuses levels out of price order, a pick that names no level, and a level with nothing it adds", () => {
    const shuffled = [
      { name: "Team", for: "", price: "$8", features: "Unlimited users" },
      { name: "Starter", for: "", price: "$0", features: "Ten users" },
      { name: "Enterprise", for: "", price: "$16", features: "Single sign-on" },
    ]
    expect(refusal({ tiers: shuffled, pick: "" }).message).toMatch(/order the levels by price/)
    expect(refusal({ pick: "Business" }).field).toBe("pick")
    expect(
      refusal({
        tiers: [
          { name: "Team", for: "", price: "$8", features: " " },
          { name: "Pro", for: "", price: "$9", features: "x" },
        ],
        pick: "",
      }).message,
    ).toMatch(/"Team" lists nothing/)
  })

  it("notes one level and a sixth, and draws them", () => {
    const offer = (count: number) => ({
      tiers: Array.from({ length: count }, (_, at) => ({
        name: `L${String(at + 1)}`,
        for: "Teams",
        price: `$${String(at * 4)}`,
        features: "Boards",
      })),
      pick: "",
    })
    expect(pastLimit("tiers", offer(5))).toEqual({ notes: [], problems: [] })
    for (const [count, said] of [
      [1, /^tiers block-count: 1 level leaves a buyer nothing/],
      [6, /^tiers block-count: 6 levels are more than the 5/],
    ] as const)
      expect(pastLimit("tiers", offer(count))).toEqual({ notes: [expect.stringMatching(said)], problems: [] })
  })
})
