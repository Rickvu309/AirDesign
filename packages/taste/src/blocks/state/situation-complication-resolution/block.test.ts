import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const parts = ["Situation", "Complication", "Resolution"]

const refusal = (props: object) => {
  try {
    block("situation-complication-resolution", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`situation-complication-resolution drew ${JSON.stringify(props)}`)
}

const formOf = (w: number) =>
  (
    block("situation-complication-resolution", {}, { theme, size, room: { w } }).props as {
      origin: { form?: string }
    }
  ).origin.form ?? "across"

describe("situation, complication, resolution", () => {
  it("runs the three parts left to right with arrows between, the resolution set apart by the accent", () => {
    const drawing = drawn("situation-complication-resolution", {})
    const boxes = parts.map((part) => drawing.at(`Part: ${part}`))
    expect(boxes.map(({ y }) => y)).toEqual([boxes[0]!.y, boxes[0]!.y, boxes[0]!.y])
    expect(boxes.map(({ x }) => x)).toEqual(boxes.map(({ x }) => x).toSorted((a, b) => a - b))
    expect(drawing.node("Then: Situation to Complication")).toBeDefined()
    expect(drawing.node("Then: Complication to Resolution")).toBeDefined()
    expect(doom.propOf(drawing.node("Part: Resolution")!, "strokes")).toHaveLength(1)
    expect(doom.propOf(drawing.node("Part: Situation")!, "strokes")).toHaveLength(0)
    expect(drawing.text("Label: Situation").chars).toBe("Today")
    expect(drawing.problems()).toEqual([])
  })

  it("stacks the parts top to bottom in boxes narrower than 1248 px", () => {
    expect([formOf(1680), formOf(1248), formOf(1000), formOf(752)]).toEqual(["across", "across", "down", "down"])
  })

  it("refuses a missing part", () => {
    expect(refusal({ complication: " " })).toMatchObject({ field: "complication" })
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("situation-complication-resolution", {}).notes).toEqual([])
  })

  it.each([
    [
      "the framework's own name as a label",
      { situationLabel: "Situation", resolutionLabel: "R:" },
      [noted("situationLabel", "block-form", '"Situation"'), noted("resolutionLabel", "block-form", '"R:"')],
    ],
    [
      "a situation past two sentences",
      { situation: "We sell in 40 stores. Sales grew 2%. Margins held." },
      [noted("situation", "block-words", "3 sentences")],
    ],
    ["a fourth point", { complication: "One\nTwo\nThree\nFour" }, [noted("complication", "block-count", "4 points")]],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("situation-complication-resolution", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
