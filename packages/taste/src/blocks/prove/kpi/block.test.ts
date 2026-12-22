import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { notesOf } from "../../../tree/index.js"

const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

function numberInk(props: object, figure: string) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("kpi", props, { theme, size })] }] })
  const number = doom.childrenOf(grown.doom, grown.ids[figure]!).find(({ name }) => name === "Number")!
  return doom.propOf(number, "text")!.spans[0]!.color
}

describe("the kpi block", () => {
  it("draws the row figure the title names in the accent and quiets the others", () => {
    const row = { variant: "row", focus: "Quarterly revenue" }
    expect(numberInk(row, "Quarterly revenue")).toEqual({ var: "accent1" })
    expect(numberInk(row, "Gross margin")).toEqual({ var: "text2" })
    expect(numberInk({ variant: "row" }, "Gross margin")).toEqual(numberInk({ variant: "row" }, "Quarterly revenue"))
  })

  it("refuses a focus that names no figure, and a focus on the single variant", () => {
    expect(() => block("kpi", { variant: "row", focus: "Churn" }, { theme, size })).toThrow(
      /kpi: focus must be "" or one of "Gross margin"/,
    )
    expect(() => block("kpi", { focus: "Gross margin" }, { theme, size })).toThrow(
      /kpi: focus picks a figure in the row variant/,
    )
  })

  it("notes a row of one or of more than four figures, draws it, and refuses by width what cannot fit", () => {
    const row = (count: number) => ({
      variant: "row",
      figures: Array.from({ length: count }, (_, at) => ({
        value: "41%",
        label: `Margin ${String(at + 1)}`,
        reference: "+6 pts",
      })),
    })
    expect(notesOf(() => drawn("kpi", {}))).toEqual([])
    expect(notesOf(() => drawn("kpi", row(4)))).toEqual([])
    for (const [count, said] of [
      [1, "single variant"],
      [5, "5 figures are more than the 4"],
      [7, "7 figures are more than the 4"],
    ] as const) {
      let chart: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (chart = drawn("kpi", row(count))))).toEqual([
        { field: "figures", code: "block-count", note: expect.stringContaining(said) },
      ])
      expect(chart!.problems(), said).toEqual([])
    }
    expect(() => drawn("kpi", row(12))).toThrow(/needs \d+ px of width/)
  })

  it("asks a House row for its figures' painted widths and gaps, no more", () => {
    const house = style("house")!.theme
    const row = (values: string[], w: number) => () =>
      block(
        "kpi",
        {
          variant: "row",
          figures: values.map((value) => ({ value, label: "Share of the business", reference: "+6 pts" })),
        },
        { theme: house, size, room: { w } },
      )
    expect(row(["4%", "9%", "2%"], 480)).not.toThrow()
    expect(row(["41%", "+14%"], 536)).not.toThrow()
    expect(row(["41%", "+14%"], 534)).toThrow(/at least 536 px wide/)
  })
})
