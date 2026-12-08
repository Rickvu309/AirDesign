import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("callout-box", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`callout-box drew ${JSON.stringify(props)}`)
}

describe("callout box", () => {
  it("opens a filled box with the kind of note in bold above the note", () => {
    const drawing = drawn("callout-box", {})
    expect(drawing.fill("Callout box")).toMatchObject({ kind: "solid", color: { var: "background2" } })
    expect(drawing.text("Kind").chars).toBe("Caveat")
    expect(drawing.text("Kind").spans.every((span) => span.bold === true)).toBe(true)
    expect(drawing.at("Note").y).toBeGreaterThan(drawing.at("Kind").y)
    expect(drawing.has("Icon")).toBe(false)
    expect(drawing.problems()).toEqual([])
  })

  it("draws an icon beside the words when given one, and up to three points as a list", () => {
    const drawing = drawn("callout-box", { label: "Note", note: "One\nTwo\nThree", icon: "info" }, "neutral")
    expect(drawing.at("Icon").x).toBeLessThan(drawing.at("Words").x)
    expect(drawing.text("Note").paras).toHaveLength(3)
  })

  it("refuses an empty note, a fourth point, a note past fifty words and an icon name that is not one", () => {
    expect(refusal({ note: " " })).toMatchObject({ field: "note" })
    expect(refusal({ note: "One\nTwo\nThree\nFour" }).message).toContain("appendix")
    expect(refusal({ note: Array.from({ length: 51 }, () => "word").join(" ") })).toMatchObject({ field: "note" })
    expect(refusal({ icon: "Warning Sign" })).toMatchObject({ field: "icon" })
  })
})
