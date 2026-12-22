import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object, room?: { readonly w: number }) => {
  try {
    block("text-columns", props, { theme, size, ...(room === undefined ? {} : { room }) })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`text-columns drew ${JSON.stringify(props)}`)
}

const column = (
  heading: string,
  text = "Orders that start on a phone now make up two in three of all online sales.",
) => ({
  heading,
  text,
})

describe("text columns", () => {
  it("sets equal columns, headings in one band and every text starting level when one heading wraps", () => {
    const columns = [
      column("Costs fall"),
      column("Service holds through the busiest weeks of the year"),
      column("Stores close the sale"),
    ]
    const drawing = drawn("text-columns", { columns })
    const texts = columns.map(({ heading }) => drawing.at(`Text cell: ${heading}`))
    const headings = columns.map(({ heading }) => drawing.at(`Heading cell: ${heading}`))
    expect(new Set(texts.map(({ y }) => y)).size).toBe(1)
    expect(new Set(texts.map(({ w }) => w)).size).toBe(1)
    expect(new Set(headings.map(({ y }) => y)).size).toBe(1)
    expect(drawing.at(`Heading: ${columns[1]!.heading}`).h).toBeGreaterThan(
      drawing.at(`Heading: ${columns[0]!.heading}`).h,
    )
    expect(drawing.text(`Heading: ${columns[0]!.heading}`).spans.every((span) => span.bold === true)).toBe(true)
    expect(drawing.problems()).toEqual([])
  })

  it("sets five to eight columns in two rows, each text under its own heading", () => {
    const names = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"]
    const drawing = drawn("text-columns", { columns: names.slice(0, 5).map((heading) => column(heading)) })
    const heads = names.slice(0, 5).map((heading) => drawing.at(`Heading cell: ${heading}`))
    expect(heads.map(({ y }) => y === heads[0]!.y)).toEqual([true, true, true, false, false])
    expect(heads[3]!.x).toBe(heads[0]!.x)
    expect(heads[3]!.y).toBeGreaterThan(drawing.at("Text cell: One").y)
    expect(drawing.at("Text cell: Four").y).toBeGreaterThan(heads[3]!.y)
    const seven = drawn("text-columns", { columns: names.map((heading) => column(heading)) })
    expect(seven.at("Heading cell: Four").y).toBe(seven.at("Heading cell: One").y)
    expect(seven.problems()).toEqual([])
  })

  it("refuses a heading with no text and a text with no heading", () => {
    expect(refusal({ columns: [column("Costs fall"), column("Service holds", " ")] }).message).toContain(
      "headings alone are a list",
    )
    expect(refusal({ columns: [column("Costs fall"), column(" ")] }).message).toContain("give column 2 a heading")
  })

  it("needs more width for each column it adds", () => {
    const minimum = (count: number) => {
      const columns = ["Costs fall", "Service holds", "Stores sell", "Staff stay"]
        .slice(0, count)
        .map((heading) => column(heading))
      return (block("text-columns", { columns }, { theme, size }).props as { sizing: { minW: number } }).sizing.minW
    }
    expect([minimum(2), minimum(3), minimum(4)]).toEqual([624, 912, 1216])
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("text-columns", {}).notes).toEqual([])
  })

  it.each([
    ["one column", { columns: [column("Costs fall")] }, [noted("columns", "block-count", "statement block")]],
    [
      "five columns",
      { columns: ["One", "Two", "Three", "Four", "Five"].map((heading) => column(heading)) },
      [noted("columns", "block-count", "5 columns")],
    ],
    [
      "a text past sixty words",
      { columns: [column("Costs fall"), column("Service holds", "word ".repeat(70).trim())] },
      [noted("columns.1.text", "block-words", "70 words")],
    ],
    [
      "columns that compare attributes",
      { columns: [column("Build", "Cost: $6.2M\nTime: 14 months"), column("Buy", "Cost: $8.9M\nTime: 5 months")] },
      [noted("columns", "block-form", "options-table")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("text-columns", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
