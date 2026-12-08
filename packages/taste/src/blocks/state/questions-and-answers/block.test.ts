import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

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

  it("refuses one question and six, naming where they belong", () => {
    expect(refusal({ questions: [two[0]] }).message).toContain("question block")
    const six = Array.from({ length: 6 }, (_, at) => pair(`Will price ${String(at)} rise?`))
    expect(refusal({ questions: six }).message).toContain("Split them by topic")
  })

  it("refuses a question with no answer, a heading that is not a question and an answer past two lines", () => {
    expect(refusal({ questions: [two[0], pair("Who do I call?", "")] }).message).toContain("decisions-needed")
    expect(refusal({ questions: [two[0], pair("Prices", "They hold.")] }).message).toContain("question mark")
    const long = Array.from({ length: 31 }, () => "word").join(" ")
    expect(refusal({ questions: [two[0], pair("Who do I call?", long)] }).message).toContain("one reason")
  })
})
