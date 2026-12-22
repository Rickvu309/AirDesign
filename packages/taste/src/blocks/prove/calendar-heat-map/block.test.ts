import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("calendar-heat-map", props)))
  return { notes, problems: chart!.problems() }
}

const day = 86_400_000
const strip = (year: number) => [
  String(year),
  Array.from({ length: (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / day }, (_, at) => 20 + ((at * 7) % 31)),
]

describe("the calendar heat map block", () => {
  it("draws one year with no note", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
  })

  it("notes a third year and draws it", () => {
    expect(noted({ years: [2023, 2024, 2025].map(strip) })).toEqual({
      notes: [{ field: "years", code: "block-count", note: expect.stringContaining("3 years are more than the 2") }],
      problems: [],
    })
  })

  it("refuses a fourth year by its height", () => {
    expect(refusal("calendar-heat-map", { years: [2022, 2023, 2024, 2025].map(strip) }).field).toBe("box")
  })

  it("draws every day of a year that spans 54 Sunday-start weeks", () => {
    const chart = drawn("calendar-heat-map", { years: [strip(2028)] })
    expect(chart.has("Day: 2028-01-01")).toBe(true)
    expect(chart.has("Day: 2028-12-31")).toBe(true)
    expect(chart.problems()).toEqual([])
  })

  it("refuses a strip with no year name and years with no reading", () => {
    expect(refusal("calendar-heat-map", { years: [["Last year", [1]]] }).message).toMatch(/four-digit year/)
    expect(
      refusal("calendar-heat-map", { years: [["2025", Array.from({ length: 365 }, () => null)]] }).message,
    ).toMatch(/at least one recorded value/)
  })
})
