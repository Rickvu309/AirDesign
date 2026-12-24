import { describe, expect, it } from "vitest"
import { costScale, labelledDays, modelColors } from "./admin-aira-scale"

const dollar = 1_000_000_000

describe("Aira's cost chart", () => {
  it.each([
    [0, 0.03],
    [0.02, 0.03],
    [1.54, 1.8],
    [3, 3],
    [7.4, 7.5],
    [160, 180],
  ])("fits $%d under a round top of $%d", (most, top) => {
    const scale = costScale(most * dollar)
    expect(scale.top).toBe(top * dollar)
    expect(scale.ticks).toEqual([top, (top * 2) / 3, top / 3, 0].map((tick) => Math.round(tick * dollar)))
  })

  it("keeps a model's colour when another family joins, and gives every model of a family its own strength", () => {
    const alone = modelColors(["claude-sonnet-5-6"])
    const joined = modelColors([null, "claude-opus-5-5", "claude-sonnet-5-5", "claude-sonnet-5-6"])
    expect(joined.get("claude-sonnet-5-6")).toEqual(alone.get("claude-sonnet-5-6"))
    expect(new Set([...joined.values()].map((fill) => JSON.stringify(fill))).size).toBe(4)
  })

  it("orders versions as numbers, so the newest is the strongest", () => {
    const colors = modelColors(["claude-sonnet-5-9", "claude-sonnet-5-10"])
    expect(colors.get("claude-sonnet-5-10")).toEqual({ backgroundColor: "var(--primary-strong)", opacity: 1 })
  })

  it.each([7, 30, 90])("always names today under %i days", (count) => {
    expect(labelledDays(count)(count - 1)).toBe(true)
  })
})
