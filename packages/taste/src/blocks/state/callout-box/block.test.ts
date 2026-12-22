import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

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

  it("refuses an empty note and an icon name that is not one", () => {
    expect(refusal({ note: " " })).toMatchObject({ field: "note" })
    expect(refusal({ icon: "Warning Sign" })).toMatchObject({ field: "icon" })
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("callout-box", {}).notes).toEqual([])
  })

  it.each([
    ["a fourth point", { note: "One\nTwo\nThree\nFour" }, [noted("note", "block-count", "4 points")]],
    [
      "ten points",
      { note: Array.from({ length: 10 }, (_, at) => `Point ${String(at)}`).join("\n") },
      [noted("note", "block-count", "10 points")],
    ],
    ["a note past fifty words", { note: "word ".repeat(100).trim() }, [noted("note", "block-words", "100 words")]],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("callout-box", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
