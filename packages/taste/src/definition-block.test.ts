import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "./index.js"
import { drawn } from "./testing/drawn-chart.js"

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
    expect(drawing.at("Defined title").y).toBeLessThan(drawing.at("Defined meaning").y)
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

  it("refuses a meaning that is not a sentence and one past about forty words", () => {
    expect(refusal({ meaning: "share of revenue kept" })).toMatchObject({ field: "meaning" })
    expect(refusal({ meaning: `${Array.from({ length: 43 }, () => "Word").join(" ")}.` }).message).toContain(
      "forty words",
    )
  })
})
