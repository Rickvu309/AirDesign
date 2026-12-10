import { describe, expect, it } from "vitest"

import { claimOf, figuresIn, sameFigure } from "./title-figures.js"

const said = (title: string) => figuresIn(title).map(({ said }) => said)

describe("a title's figures are digits with a unit, or the fraction and multiple words", () => {
  it.each([
    ["Global buyout value dropped by more than a third in 2022 to $654B", ["more than a third", "$654B"]],
    ["Global AuM grew by 12% in 2024 to $128 trillion", ["12%", "$128 trillion"]],
    [
      "Global data centre demand is anticipated to more than double, reaching ~220 GW by 2030",
      ["more than double", "~220 GW"],
    ],
    ["Since 2014, organic growth accounted for only a quarter of AuM gains", ["a quarter"]],
    ["Small-business customers churn at 31% a year, three times the enterprise rate", ["31%", "three times"]],
    ["The programme cut operating cost by $1.2B, two thirds of it from procurement", ["$1.2B", "two thirds"]],
    ["Nearly half of knowledge workers now work remotely three or more days a week", ["Nearly half"]],
    ["The cost of solar power has fallen by nine tenths in a decade", ["nine tenths"]],
    ["Automated warehouses ship 2x the orders per worker", ["2x"]],
    ["Services now make up 45% of revenue, up from 28% in 2020", ["45%"]],
    ["Gross margin rose 3 percentage points to 21%", ["3 percentage points", "21%"]],
    ["Revenue grew 12% from 2020 to 2025", ["12%"]],
  ])("%s", (title, figures) => {
    expect(said(title)).toEqual(figures)
  })

  it.each([
    "Luxury markets 2025: tectonic shifts under the surface of stable performance",
    "Container freight rates in 2025 are back near their level before the 2021 spike",
    "Revenue rose in every month of the first half",
    "Every region grew at double-digit rates",
    "Freight costs took three points of margin this year",
    "The buyout category has averaged growth for two decades",
    "Our top 10 accounts renewed in Q3 2024",
    "Prices rose 10 to 12% in 2025",
    "Prices rose 10-12% in 2025",
    "The market is worth $10B to $12B",
    "A 2 x 2 matrix sorts the risks",
    "Revenue of 1 200 000 EUR",
    "Doanh thu đạt 1.200,5 tỷ đồng",
  ])("finds no figure in %s", (title) => {
    expect(said(title)).toEqual([])
  })
})

describe("the claim a panel shows is the first figure in digits, else the first in words", () => {
  it.each([
    ["Electric cars reached 22% of new car sales, more than twice the US share", "22%"],
    ["Global buyout value dropped by more than a third in 2022 to $654B", "$654B"],
    ["Nearly half of knowledge workers now work remotely", "~50%"],
    ["Compute demand grows twice as fast as chip efficiency", "2x"],
  ])("%s", (title, digits) => {
    expect(claimOf(figuresIn(title))?.digits).toBe(digits)
  })

  it("matches a panel's digits to a word figure within a fifth, and digits only exactly", () => {
    const [half] = figuresIn("Nearly half of workers")
    const [panel] = figuresIn("47%", true)
    expect(sameFigure(half!, panel!)).toBe(true)
    expect(sameFigure(figuresIn("90%")[0]!, figuresIn("89%")[0]!)).toBe(false)
    expect(sameFigure(figuresIn("$1.2B")[0]!, figuresIn("$1,200M")[0]!)).toBe(true)
  })
})

describe("reading a figure takes time in step with the title's length", () => {
  it.each(["half ", "nearly half ", "two thirds ", "two times ", "1%", "1 ", "1-"])("%j", (unit) => {
    const hostile = unit.repeat(Math.ceil(65_536 / unit.length))
    const started = performance.now()
    figuresIn(hostile, true)
    expect(performance.now() - started).toBeLessThan(1_000)
  })
})
