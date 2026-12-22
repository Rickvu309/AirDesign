import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("assumptions", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`assumptions drew ${JSON.stringify(props)}`)
}

const row = (assumption: string, value = "3%", confidence = "High") => ({ assumption, value, confidence })
const two = [row("Prices rise with inflation"), row("Every store renews its lease", "", "low")]

describe("assumptions", () => {
  it("sets each assumption in bold with its value and a confidence in words, under the column heads and above the basis", () => {
    const drawing = drawn("assumptions", { assumptions: two, basis: "Set by Finance" })
    expect(drawing.has("Head: Confidence")).toBe(true)
    expect(drawing.at("Assumption: Prices rise with inflation").y).toBe(
      drawing.at("Rating: Prices rise with inflation").y,
    )
    expect(drawing.text("Rated").chars).toBe("Low")
    expect(drawing.has("Basis")).toBe(true)
    expect(drawing.text("Key").chars).toContain("High")
    expect(drawing.at("Key").y).toBeLessThan(drawing.at("Basis").y)
    expect(drawing.problems()).toEqual([])
  })

  it("leaves a blank value empty, never a dash, and refuses a blank confidence naming the scale", () => {
    const drawing = drawn("assumptions", {
      assumptions: [row("Every store renews its lease", "", "Medium"), row("Rents stay flat", "", "Low")],
      basis: "",
    })
    expect(drawing.has("Words")).toBe(true)
    expect(drawing.has("Basis")).toBe(false)
    expect(refusal({ assumptions: [two[0], row("Rents stay flat", "0%", "")] }).message).toContain(
      "High, Medium or Low",
    )
  })

  it("refuses a confidence off the scale, a blank assumption, and nine rows only for their height", () => {
    expect(refusal({ assumptions: [two[0], row("Rents stay flat", "0%", "Likely")] }).message).toContain(
      "High, Medium or Low",
    )
    expect(refusal({ assumptions: [two[0], row(" ")] }).message).toContain("state assumption 2")
    expect(refusal({ assumptions: Array.from({ length: 9 }, (_, at) => row(`Rule ${String(at)}`)) })).toMatchObject({
      field: "box",
      message: expect.stringMatching(/needs \d+ px of height/),
    })
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("assumptions", {}).notes).toEqual([])
  })

  it.each([
    ["one assumption", { assumptions: [two[0]] }, [noted("assumptions", "block-count", "callout-box")]],
    [
      "an assumption past twenty words",
      { assumptions: [two[0], row("word ".repeat(30).trim())] },
      [noted("assumptions.1.assumption", "block-words", "30 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("assumptions", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
