import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { isText, layersOf } from "../../../testing/layers.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("definition", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`definition drew ${JSON.stringify(props)}`)
}

describe("definition", () => {
  it("sets the term first, its spelled-out parts and its meaning, and marks its own working definition", () => {
    const drawing = drawn("definition", {})
    const layers = layersOf("definition", theme, formats[0]!).filter(isText)
    const term = layers.find(({ name }) => name === "Defined term")!
    const meaning = layers.find(({ name }) => name === "Defined meaning")!
    expect(term.box.x).toBeLessThan(meaning.box.x)
    expect(term.box.y).toBeLessThan(meaning.box.y)
    expect(term.fontSize).toBeGreaterThan(meaning.fontSize)
    expect(drawing.text("Defined spelled").chars).toBe("Net revenue retention")
    expect(drawing.text("Working").chars).toBe("Our working definition")
    expect(drawing.problems()).toEqual([])
  })

  it("quotes a borrowed meaning and names its source in place of the working mark", () => {
    const drawing = drawn("definition", { source: "Finance glossary, 2026" })
    expect(drawing.text("Defined meaning").chars.startsWith("“")).toBe(true)
    expect(drawing.text("Defined source").chars).toBe("Source: Finance glossary, 2026")
    expect(drawing.has("Working")).toBe(false)
  })

  it("refuses an empty meaning and one too long for the slide's height", () => {
    expect(refusal({ meaning: " " })).toMatchObject({ field: "meaning" })
    expect(refusal({ meaning: `${Array.from({ length: 200 }, () => "Word").join(" ")}.` })).toMatchObject({
      field: "box",
    })
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("definition", {}).notes).toEqual([])
  })

  it.each([
    [
      "a meaning that is not a sentence",
      { meaning: "share of revenue kept" },
      [noted("meaning", "block-form", "complete sentence")],
    ],
    [
      "a meaning past about forty words",
      { meaning: `Word ${"word ".repeat(59).trim()}.` },
      [noted("meaning", "block-words", "60 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("definition", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
