import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"

const { theme } = styles[0]!
const { size } = formats[0]!

const refusal = (props: object) => {
  try {
    block("themes", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`themes drew ${JSON.stringify(props)}`)
}

const theme1 = {
  theme: "Drivers want fixed routes",
  quote: "I know every door on my route, and a new one costs me an hour.",
  by: "Driver, Leeds",
  raised: "Raised by 8 of 12 drivers",
}
const theme2 = { theme: "Depots plan loads by hand", quote: "", by: "", raised: "Raised by 6 of 12 drivers" }

describe("themes", () => {
  it("sets each finding beside its quote, level, with who raised it under the finding and the role under the quote", () => {
    const drawing = drawn("themes", { themes: [theme1, { ...theme1, theme: "Vans leave late", raised: "" }] })
    expect(drawing.at("Theme: Drivers want fixed routes").y).toBe(drawing.at("Evidence: Drivers want fixed routes").y)
    expect(drawing.at("Theme: Drivers want fixed routes").x).toBeLessThan(
      drawing.at("Evidence: Drivers want fixed routes").x,
    )
    expect(drawing.text("Raised: Drivers want fixed routes").chars).toBe("Raised by 8 of 12 drivers")
    expect(drawing.text("Quote: Drivers want fixed routes words").chars.replaceAll("\u00a0", " ")).toBe(
      `“${theme1.quote}”`,
    )
    expect(drawing.text("Quote: Drivers want fixed routes by").chars).toBe("Driver, Leeds")
    expect(drawing.has("Raised: Vans leave late")).toBe(false)
    expect(drawing.problems()).toEqual([])
  })

  it("shows the count in place of a missing quote, and refuses a theme with neither", () => {
    const drawing = drawn("themes", { themes: [theme1, theme2] })
    expect(drawing.at("Raised: Depots plan loads by hand").x).toBe(drawing.at("Quote: Drivers want fixed routes").x)
    expect(refusal({ themes: [theme1, { ...theme2, raised: "" }] }).message).toContain("nothing supports it")
  })

  it("refuses a quote with no source, a quote past about thirty words and seven themes", () => {
    expect(refusal({ themes: [theme1, { ...theme1, theme: "Vans leave late", by: "" }] }).message).toContain(
      "role or a group",
    )
    const long = Array.from({ length: 34 }, () => "word").join(" ")
    expect(refusal({ themes: [theme1, { ...theme1, theme: "Vans leave late", quote: long }] }).message).toContain(
      "ellipsis",
    )
    const seven = Array.from({ length: 7 }, (_, at) => ({ ...theme1, theme: `Finding ${String(at)}` }))
    expect(refusal({ themes: seven })).toMatchObject({ field: "themes" })
  })
})
