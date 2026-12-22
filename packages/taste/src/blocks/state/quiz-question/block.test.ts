import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object) => () => block("quiz-question", props, { theme, size })

describe("quiz-question", () => {
  it("adds no note to its own sample", () => {
    expect(drawnNotes("quiz-question", {}).notes).toEqual([])
  })

  it.each([
    [
      "two alternatives in a multiple choice",
      { alternatives: ["Cost", "Revenue"] },
      [noted("alternatives", "block-count", "binary")],
    ],
    [
      "six alternatives",
      { alternatives: ["1", "2", "3", "4", "5", "6"], answerKey: "F" },
      [noted("alternatives", "block-count", "6 alternatives")],
    ],
    [
      "none of the above",
      { alternatives: ["Cost", "Revenue", "None of the above"] },
      [noted("alternatives.2", "block-form", "depends on the other choices")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("quiz-question", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it.each([
    ["one alternative", { alternatives: ["Cost"] }, /at least two alternatives/],
    [
      "more alternatives than letters",
      { alternatives: ["1", "2", "3", "4", "5", "6", "7"] },
      /letters run from A to F/,
    ],
    [
      "three choices in a binary prompt",
      { mode: "binary", alternatives: ["Yes", "No", "Maybe"] },
      /exactly two choices/,
    ],
    ["a blank alternative", { alternatives: ["Cost", " ", "Revenue"] }, /its answer text/],
    ["two alternatives with one answer", { alternatives: ["Cost", "cost", "Revenue"] }, /a different answer/],
    ["a key for no choice", { answerKey: "E" }, /existing choice/],
  ])("refuses %s", (_, props, message) => {
    expect(draw(props)).toThrow(message)
  })
})
