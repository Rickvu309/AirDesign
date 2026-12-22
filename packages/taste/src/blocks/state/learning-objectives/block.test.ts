import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object) => () => block("learning-objectives", props, { theme, size })

describe("learning-objectives", () => {
  it("adds no note to its own sample", () => {
    expect(drawnNotes("learning-objectives", {}).notes).toEqual([])
  })

  it.each([
    ["one objective", { objectives: ["Count the errors"] }, [noted("objectives", "block-count", "one objective")]],
    [
      "eight objectives",
      { objectives: Array.from({ length: 8 }, (_, at) => `Count batch ${String(at)}`) },
      [noted("objectives", "block-count", "8 objectives")],
    ],
    [
      "an objective no one can observe",
      { objectives: ["Know the process", "Count the errors"] },
      [noted("objectives.0", "block-form", "observe")],
    ],
    [
      "two objectives that match",
      { objectives: ["Count the errors", "count the errors"] },
      [noted("objectives", "block-form", "same thing")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("learning-objectives", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it.each([
    ["no objectives", { objectives: [] }, /every objective/],
    ["a blank objective", { objectives: ["Count the errors", " "] }, /every objective/],
    [
      "twenty objectives, only for their height",
      { objectives: Array.from({ length: 20 }, (_, at) => `Count batch ${String(at)}`) },
      /needs \d+ px of height/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(draw(props)).toThrow(message)
  })
})
