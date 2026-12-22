import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("question", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`question drew ${JSON.stringify(props)}`)
}

describe("question", () => {
  it("sets the question as the largest text, a smaller follow-up beneath and the section lead above", () => {
    const drawing = drawn("question", { lead: "Part 2" })
    const [lead, asked, followUp] = ["Lead", "Asked", "Follow-up"].map((name) => drawing.at(name))
    expect(lead!.y).toBeLessThan(asked!.y)
    expect(followUp!.y).toBeGreaterThanOrEqual(asked!.y + asked!.h)
    expect(drawing.text("Asked").chars).toBe("What would double our exports by 2030?")
    expect(drawing.problems()).toEqual([])
    expect(drawn("question", { followUp: "" }).has("Follow-up")).toBe(false)
  })

  it("refuses an empty question, and one too long for the slide's height", () => {
    expect(refusal({ question: " " })).toMatchObject({ field: "question" })
    expect(refusal({ question: `${"word ".repeat(45)}?` })).toMatchObject({ field: "box" })
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("question", {}).notes).toEqual([])
  })

  it.each([
    ["two questions", { question: "Where are we? Where next?" }, [noted("question", "block-form", "2 questions")]],
    ["a statement", { question: "We will double exports" }, [noted("question", "block-form", "question mark")]],
    ["a question in the follow-up", { followUp: "And why now?" }, [noted("followUp", "block-form", "second question")]],
    [
      "a question past twelve words",
      { question: "What would it take for us to double exports to the five largest markets by 2030?" },
      [noted("question", "block-words", "16 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("question", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
