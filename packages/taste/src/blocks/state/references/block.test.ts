import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object) => () => block("references", props, { theme, size })

describe("references", () => {
  it("adds no note to its own sample", () => {
    expect(drawnNotes("references", {}).notes).toEqual([])
  })

  it.each([
    [
      "sixteen citations",
      { entries: Array.from({ length: 16 }, (_, at) => `Knuth DE. Report ${String(at)}.`) },
      [noted("entries", "block-count", "16 citations")],
    ],
    [
      "a citation past two lines",
      { entries: ["word ".repeat(30).trim()] },
      [noted("entries.0", "block-words", "149 characters")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("references", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it.each([
    ["no citations", { entries: [] }, /at least one citation/],
    ["numbers past 99", { startAt: 98, entries: ["One.", "Two.", "Three."] }, /these run to 100/],
    [
      "forty citations, only for their height",
      { entries: Array.from({ length: 40 }, (_, at) => `Report ${String(at)}.`) },
      /needs \d+ px of height/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(draw(props)).toThrow(message)
  })

  it("sets citations past one column's height in two columns, numbered down then across", () => {
    const entries = Array.from({ length: 13 }, (_, at) => `Report ${String(at + 1)}.`)
    const { chart } = drawnNotes("references", { entries })
    expect(chart.text("Citation number: Report 8.").chars).toBe("8.")
    expect(chart.at("Citation: Report 8.").y).toBe(chart.at("Citation: Report 1.").y)
    expect(chart.at("Later citations").x).toBeGreaterThan(chart.at("Citations").x + chart.at("Citations").w)
  })
})
