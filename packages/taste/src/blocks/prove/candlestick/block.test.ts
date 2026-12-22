import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("candlestick", props)))
  return { notes, problems: chart!.problems() }
}

const sessions = (count: number) =>
  Array.from({ length: count }, (_, at) => [
    new Date(Date.UTC(2025, 0, 1 + at)).toISOString().slice(0, 10),
    [50.5, 52.5, 49.5, 50 + (at % 3)],
  ])

describe("the candlestick block", () => {
  it("notes one trading period and more than sixty, and draws them", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
    expect(drawn("candlestick", { sessions: sessions(1) }).text("Session: 2025-01-01").chars).toBe("1 Jan")
  })

  for (const [count, words] of [
    [1, "1 trading period is fewer than the 2"],
    [61, "61 trading periods are more than the 60"],
    [120, "120 trading periods are more than the 60"],
  ] as const)
    it(`notes one trading period and more than sixty, and draws them: ${String(words)}`, () => {
      expect(noted({ sessions: sessions(count) })).toEqual({
        notes: [{ field: "sessions", code: "block-count", note: expect.stringContaining(words) }],
        problems: [],
      })
    })

  it("notes prices missing without a reason, which leave an empty place", () => {
    const gaps = sessions(8).map(([date, prices], at) => [date, at > 2 && at < 7 ? null : prices])
    expect(noted({ sessions: gaps })).toEqual({
      notes: [{ field: "gapNote", code: "block-form", note: expect.stringContaining("Say in gapNote") }],
      problems: [],
    })
    expect(noted({ sessions: gaps, gapNote: "4 to 7 January: exchange closed." }).notes).toEqual([])
  })

  it("refuses no trading period and periods without one price", () => {
    expect(refusal("candlestick", { sessions: [] }).message).toMatch(/at least one trading period/)
    expect(refusal("candlestick", { sessions: [["2025-06-03", null]] }).message).toMatch(/complete price tuple/)
  })
})
