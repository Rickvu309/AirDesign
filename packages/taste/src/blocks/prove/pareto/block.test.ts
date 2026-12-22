import { describe, expect, it } from "vitest"

import { drawn, right } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

const causes = [
  ["Stock shortage", 38],
  ["Label reprint", 23],
  ["Carrier handoff", 13],
  ["Late packing", 11],
  ["Address check", 9],
  ["Other", 6],
]

describe("the pareto block", () => {
  it.each([
    [1, "**38%** from the top cause"],
    [2, "**61%** from the first 2"],
    [4, "**85%** from the first 4"],
  ])("says the share of the leading causes in words that read for %i", (vital, said) => {
    const chart = drawn("pareto", { causes, vital })
    expect(chart.text("Vital share").chars.replace(/\*/g, "")).toBe(said.replace(/\*/g, ""))
    expect(chart.problems()).toEqual([])
  })

  it("marks the leading causes when every cause counts the same", () => {
    const chart = drawn("pareto", { causes: causes.map(([name]) => [name, 10]) })
    expect(chart.text("Vital share").chars).toBe("50% from the first 3")
    expect(chart.problems()).toEqual([])
  })

  it("notes more than nine causes, draws them, and refuses for size when they cannot fit", () => {
    const words = ["Stock shortage", "Label reprint", "Late packing", "Address check", "Seal damage", "Wrong pallet"]
    const many = (count: number) =>
      Array.from({ length: count }, (_, at) => [`${words[at % words.length]!} ${String(at + 1)}`, 100 - at])
    expect(notesOf(() => drawn("pareto", { causes }))).toEqual([])
    for (const count of [10, 12]) {
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("pareto", { causes: many(count) })))).toEqual([
        { field: "causes", code: "block-count", note: expect.stringContaining(`${String(count)} causes`) },
      ])
      expect(chart!.problems(), String(count)).toEqual([])
      const names = many(count).map(([name]) => chart!.at(`Cause: ${String(name)}`))
      expect(names.slice(1).every((box, at) => box.x - right(names[at]!) > 8)).toBe(true)
    }
    expect(() => drawn("pareto", { causes: many(24) })).toThrow(expect.objectContaining({ field: "box" }))
  })

  it("refuses one cause, an unexplained unknown cause and Other among the leading causes", () => {
    const refused = (props: object, field: string) =>
      expect(() => drawn("pareto", props)).toThrow(expect.objectContaining({ field }))
    refused({ causes: causes.slice(0, 1) }, "causes")
    refused({ causes: [...causes, ["Unknown", null]] }, "note")
    refused({ causes, vital: 6 }, "vital")
  })
})
