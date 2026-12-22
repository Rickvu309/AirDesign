import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

const many = (count: number, series = 2) => ({
  categories: Array.from({ length: count }, (_, at) => `Area ${String(at + 1)}`),
  series: ["Actual", "Plan", "Forecast", "Last year"]
    .slice(0, series)
    .map((name, k) => [name, Array.from({ length: count }, (_, at) => 40 - at + k * 3)]),
})

describe("grouped and stacked bars", () => {
  it("notes one category or more than eight, and draws them", () => {
    for (const [name, variants, most] of [
      ["bar", ["grouped", "stacked", "100%"], 12],
      ["column", ["grouped"], 16],
    ] as const)
      for (const variant of variants) {
        expect(notesOf(() => drawn(name, { variant }))).toEqual([])
        for (const count of [1, 9, most]) {
          let chart: ReturnType<typeof drawn> | undefined
          expect(notesOf(() => (chart = drawn(name, { variant, ...many(count) })))).toEqual([
            {
              field: "categories",
              code: "block-count",
              note: expect.stringMatching(count === 1 ? /^1 category/ : /^\d+ categories are more than the 8/),
            },
          ])
          expect(chart!.problems(), `${name} ${variant} ${String(count)}`).toEqual([])
        }
      }
  })

  it("notes a single series and draws it", () => {
    for (const [name, variant] of [
      ["bar", "grouped"],
      ["bar", "stacked"],
      ["bar", "100%"],
      ["column", "grouped"],
    ] as const) {
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn(name, { variant, ...many(3, 1) })))).toEqual([
        { field: "series", code: "block-count", note: expect.stringMatching(/^1 series/) },
      ])
      expect(chart!.problems(), `${name} ${variant}`).toEqual([])
    }
  })

  it("refuses for its size when the bars cannot fit, and keeps the data refusals", () => {
    const refused = (props: object, field: string) =>
      expect(() => drawn("bar", props)).toThrow(expect.objectContaining({ field }))
    refused({ variant: "grouped", ...many(24, 4) }, "box")
    refused(
      {
        variant: "stacked",
        categories: ["A", "B"],
        series: [
          ["Actual", [1]],
          ["Plan", [2, 3]],
        ],
      },
      "series",
    )
    refused(
      {
        variant: "stacked",
        categories: ["A", "B"],
        series: [
          ["Actual", [1, -2]],
          ["Plan", [2, 3]],
        ],
      },
      "series",
    )
  })
})
