import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object) => () => block("disclaimer", props, { theme, size })

describe("disclaimer", () => {
  it("adds no note to its own sample", () => {
    expect(drawnNotes("disclaimer", {}).notes).toEqual([])
  })

  it.each([
    [
      "three notices",
      {
        notices: Array.from({ length: 3 }, (_, at) => ({
          heading: `Notice ${String(at)}`,
          text: "Estimates may change.",
        })),
      },
      [noted("notices", "block-count", "3 notices")],
    ],
    [
      "long notices",
      { notices: [{ heading: "Scope", text: "word ".repeat(120).trim() }] },
      [noted("notices", "block-words", "120 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("disclaimer", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it.each([
    ["no notices", { notices: [] }, /a heading and its approved wording/],
    ["a notice with no wording", { notices: [{ heading: "Scope", text: " " }] }, /a heading and its approved wording/],
    [
      "six notices, only for their height",
      {
        notices: Array.from({ length: 6 }, (_, at) => ({
          heading: `Notice ${String(at)}`,
          text: "Estimates may change.",
        })),
      },
      /needs \d+ px of height/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(draw(props)).toThrow(message)
  })
})
