import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("questions-and-answers", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`questions-and-answers drew ${JSON.stringify(props)}`)
}

const pair = (question: string, answer = "No. Prices hold until the new contract in June.") => ({ question, answer })
const two = [pair("Will prices rise?"), pair("Who do I call?", "Your account manager, as today.")]

describe("questions and answers", () => {
  it("sets each bold question level with its answer, in their own columns, under the topic", () => {
    const drawing = drawn("questions-and-answers", { topic: "The new contract", questions: two })
    for (const { question } of two) {
      expect(drawing.at(`Asked: ${question}`).y).toBe(drawing.at(`Answered: ${question}`).y)
      expect(drawing.at(`Asked: ${question}`).x).toBeLessThan(drawing.at(`Answered: ${question}`).x)
      expect(drawing.text(`Question: ${question}`).spans.every((span) => span.bold === true)).toBe(true)
    }
    expect(drawing.at("Topic").y).toBeLessThan(drawing.at("Pairs").y)
    expect(drawing.has("Topic")).toBe(true)
    expect(drawn("questions-and-answers", { topic: "", questions: two }).has("Topic")).toBe(false)
    expect(drawing.problems()).toEqual([])
  })

  it("refuses a question with no answer and an answer with no question", () => {
    expect(refusal({ questions: [two[0], pair("Who do I call?", "")] }).message).toContain("decisions-needed")
    expect(refusal({ questions: [two[0], pair(" ")] }).message).toContain("write question 2")
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("questions-and-answers", {}).notes).toEqual([])
  })

  it.each([
    ["one question", { questions: [two[0]] }, [noted("questions", "block-count", "question block")]],
    [
      "six questions",
      { questions: Array.from({ length: 6 }, (_, at) => pair(`Will price ${String(at)} rise?`)) },
      [noted("questions", "block-count", "6 questions")],
    ],
    [
      "a heading that is not a question",
      { questions: [two[0], pair("Prices", "They hold.")] },
      [noted("questions.1.question", "block-form", "question mark")],
    ],
    [
      "an answer past two lines",
      { questions: [two[0], pair("Who do I call?", "word ".repeat(40).trim())] },
      [noted("questions.1.answer", "block-words", "40 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("questions-and-answers", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
