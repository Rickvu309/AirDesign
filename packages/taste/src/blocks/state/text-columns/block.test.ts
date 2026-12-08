import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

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

  it("refuses one column and five, naming the block to use instead", () => {
    expect(refusal({ columns: [column("Costs fall")] })).toMatchObject({ field: "columns" })
    expect(refusal({ columns: [column("Costs fall")] }).message).toContain("statement")
    const five = ["One", "Two", "Three", "Four", "Five"].map((heading) => column(heading))
    expect(refusal({ columns: five }).message).toContain("takeaways")
  })

  it("refuses a heading with no text, a text past sixty words and columns that compare attributes", () => {
    expect(refusal({ columns: [column("Costs fall"), column("Service holds", " ")] }).message).toContain(
      "headings alone are a list",
    )
    const long = Array.from({ length: 61 }, () => "word").join(" ")
    expect(refusal({ columns: [column("Costs fall"), column("Service holds", long)] }).message).toContain("60 words")
    const grid = [column("Build", "Cost: $6.2M\nTime: 14 months"), column("Buy", "Cost: $8.9M\nTime: 5 months")]
    expect(refusal({ columns: grid }).message).toContain("options-table")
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
})
