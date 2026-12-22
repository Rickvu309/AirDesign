import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object) => () => block("summary-box", props, { theme, size })

describe("summary-box", () => {
  it("adds no note to its own sample", () => {
    expect(drawnNotes("summary-box", {}).notes).toEqual([])
  })

  it.each([
    ["one point", { points: ["We need approval."] }, [noted("points", "block-count", "one point")]],
    [
      "eight points",
      { points: Array.from({ length: 8 }, (_, at) => `Depot ${String(at)} is late.`) },
      [noted("points", "block-count", "8 points")],
    ],
    [
      "a point past twenty words",
      { points: ["word ".repeat(30).trim(), "Approve the pilot."] },
      [noted("points.0", "block-words", "30 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("summary-box", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it.each([
    ["no points", { points: [] }, /at least one point/],
    ["a blank point", { points: ["Approve it.", " "] }, /points/],
    [
      "sixteen points, only for their height",
      { points: Array.from({ length: 16 }, (_, at) => `Depot ${String(at)} is late.`) },
      /needs \d+ px of height/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(draw(props)).toThrow(message)
  })
})
