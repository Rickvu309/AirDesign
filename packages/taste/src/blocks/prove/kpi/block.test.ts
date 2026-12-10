import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style, styles } from "../../../index.js"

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
