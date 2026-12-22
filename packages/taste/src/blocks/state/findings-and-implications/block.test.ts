import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("findings-and-implications", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`findings-and-implications drew ${JSON.stringify(props)}`)
}

const pair = (finding: string, implication = "Fix the checkout on small screens first.") => ({ finding, implication })
const two = [
  pair("Half of customers order on a phone."),
  pair("Delivery costs rose 9% this year.", "Charge for next-day delivery."),
]

describe("findings and implications", () => {
  it("sets each finding on the left level with its implication on the right, an arrow pointing from one to the other", () => {
    const drawing = drawn("findings-and-implications", { pairs: two })
    for (const { finding } of two) {
      const [found, means] = [drawing.at(`Found: ${finding}`), drawing.at(`Means: ${finding}`)]
      expect(found.y).toBe(means.y)
      expect(found.h).toBe(means.h)
      expect(found.x + found.w).toBeLessThan(means.x)
      expect(drawing.node(`Leads to: ${finding}`)).toBeDefined()
    }
    expect(drawing.text("Found heading").chars).toBe("What we found")
    expect(drawing.text("Means heading").chars).toBe("What it means for us")
    expect(drawing.problems()).toEqual([])
  })

  it("lists up to three implications of one finding", () => {
    const many = pair(
      "Delivery costs rose 9% this year.",
      "Charge for next-day delivery\nKeep standard delivery free\nReview the courier contract",
    )
    const drawing = drawn("findings-and-implications", { pairs: [two[0], many] })
    expect(drawing.text("Implication: Delivery costs rose 9% this year.").paras).toHaveLength(3)
  })

  it("refuses a finding with no implication and an implication with no finding", () => {
    expect(refusal({ pairs: [two[0], pair("Costs rose 9%.", "")] }).message).toContain("takeaways")
    expect(refusal({ pairs: [two[0], pair(" ")] }).message).toContain("give pair 2 a finding")
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("findings-and-implications", {}).notes).toEqual([])
  })

  it.each([
    ["one pair", { pairs: [two[0]] }, [noted("pairs", "block-count", "problem-and-solution")]],
    [
      "seven pairs",
      { pairs: Array.from({ length: 7 }, (_, at) => pair(`Finding ${String(at)}`, "Act on it")) },
      [noted("pairs", "block-count", "7 findings")],
    ],
    [
      "a finding past twenty-five words",
      { pairs: [two[0], pair("word ".repeat(30).trim())] },
      [noted("pairs.1.finding", "block-words", "30 words")],
    ],
    [
      "an implication past thirty words",
      { pairs: [two[0], pair("Costs rose 9%.", "word ".repeat(40).trim())] },
      [noted("pairs.1.implication", "block-words", "40 words")],
    ],
    [
      "a fourth implication",
      { pairs: [two[0], pair("Costs rose 9%.", "One\nTwo\nThree\nFour")] },
      [noted("pairs.1.implication", "block-count", "4 implications")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("findings-and-implications", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
