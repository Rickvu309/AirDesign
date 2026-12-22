import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("control-chart", props)))
  return { notes, problems: chart!.problems() }
}

const samples = (count: number) =>
  Array.from({ length: count }, (_, at): [string, number | null] => [`W${String(at + 1)}`, 26 + ((at * 7) % 9)])
const limits = (count: number, apart = 4) =>
  Array.from({ length: count }, (_, at) => [`W${String(at * apart + 1)}`, [19 - (at % 2), 29, 39 + (at % 2)]])

describe("the control chart block", () => {
  it("notes more than forty samples and more than four phases, and draws them", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
  })

  for (const count of [5, 10])
    it(`notes more than forty samples and more than four phases, and draws them: ${String(count)}`, () => {
      expect(noted({ samples: samples(40), limits: limits(count), change: "Shift changes" })).toEqual({
        notes: [
          {
            field: "limits",
            code: "block-count",
            note: expect.stringContaining(`${String(count)} phases are more than the 4`),
          },
        ],
        problems: [],
      })
    })

  for (const count of [41, 80])
    it(`notes more than forty samples and more than four phases, and draws them: ${String(count)}`, () => {
      expect(noted({ samples: samples(count), limits: limits(1) })).toEqual({
        notes: [
          {
            field: "samples",
            code: "block-count",
            note: expect.stringContaining(`${String(count)} samples are more than the 40`),
          },
        ],
        problems: [],
      })
    })

  it("notes a missing observation and recalculated limits that give no reason", () => {
    const gap = samples(12).map(([name, value], at) => [name, at === 5 ? null : value])
    expect(noted({ samples: gap, limits: limits(1) })).toEqual({
      notes: [{ field: "note", code: "block-form", note: expect.stringContaining("Say in note why") }],
      problems: [],
    })
    expect(noted({ change: "" })).toEqual({
      notes: [{ field: "change", code: "block-form", note: expect.stringContaining("State the process change") }],
      problems: [],
    })
  })

  it("refuses one sample, samples with no value and limits out of order", () => {
    const refused = (props: object) => refusal("control-chart", { limits: limits(1), ...props }).message
    expect(refused({ samples: samples(1) })).toMatch(/2 or more samples/)
    expect(refused({ samples: samples(3).map(([name]) => [name, null]) })).toMatch(/at least one measured/)
    expect(refused({ limits: [["W1", [39, 29, 19]]] })).toMatch(/ordered limits/)
  })
})
