import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("principles", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`principles drew ${JSON.stringify(props)}`)
}

const principle = (
  name: string,
  explanation = "Orders go to the closest depot with stock, even when another is cheaper.",
) => ({
  name,
  explanation,
})
const three = [
  principle("Serve the nearest depot first"),
  principle("Keep one van per route"),
  principle("Pay drivers per day"),
]

describe("principles", () => {
  it("numbers each principle and sets its bold name level with its explanation, at one size", () => {
    const drawing = drawn("principles", { principles: three })
    three.forEach(({ name }, at) => {
      expect(drawing.at(`Principle: ${name}`).y).toBe(drawing.at(`Meaning: ${name}`).y)
      expect(drawing.at(`Principle: ${name}`).x).toBeLessThan(drawing.at(`Meaning: ${name}`).x)
      expect(drawing.text(`Number: ${name}`).chars).toBe(String(at + 1))
      expect(drawing.text(`Name: ${name}`).spans.every((span) => span.bold === true)).toBe(true)
      expect(drawing.text(`Name: ${name}`).style).toBe(drawing.text(`Explanation: ${name}`).style)
    })
    const rows = three.map(({ name }) => drawing.at(`Principle: ${name}`).y)
    expect(rows).toEqual(rows.toSorted((a, b) => a - b))
    expect(drawing.problems()).toEqual([])
  })

  it("drops the numbers when asked and lists up to three points in place of a sentence", () => {
    const points = principle("Keep one van per route", "Fewer missed doors\nShorter training\nOne driver to call")
    const drawing = drawn("principles", { principles: [three[0]!, points], marker: "plain" })
    expect(drawing.has("Number: Keep one van per route")).toBe(false)
    expect(drawing.text("Explanation: Keep one van per route").paras).toHaveLength(3)
    const four = principle("Keep one van per route", "One\nTwo\nThree\nFour")
    expect(refusal({ principles: [three[0]!, four] }).message).toContain("three short points")
  })

  it("refuses one principle, ten, a name past six words and a name with no explanation", () => {
    expect(refusal({ principles: [three[0]!] }).message).toContain("statement")
    expect(
      refusal({ principles: Array.from({ length: 10 }, (_, at) => principle(`Rule ${String(at)}`)) }).message,
    ).toContain("split them by area")
    expect(
      refusal({ principles: [three[0]!, principle("Always serve the nearest depot first in town")] }).message,
    ).toContain("six words")
    expect(refusal({ principles: [three[0]!, principle("Keep one van", "")] })).toMatchObject({ field: "principles" })
  })
})
