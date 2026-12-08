import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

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

  it("refuses two questions, a statement and a question past twelve words", () => {
    expect(refusal({ question: "Where are we? Where next?" }).message).toContain("questions-and-answers")
    expect(refusal({ question: "We will double exports" })).toMatchObject({ field: "question" })
    expect(refusal({ followUp: "And why now?" })).toMatchObject({ field: "followUp" })
    expect(
      refusal({ question: "What would it take for us to double exports to the five largest markets by 2030?" }).message,
    ).toContain("followUp")
  })
})
