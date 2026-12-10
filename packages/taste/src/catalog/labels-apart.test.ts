import { describe, expect, it } from "vitest"

import { block, BlockPropertyError, formats, style } from "../index.js"

const theme = style("consulting")!.theme
const wide = { theme, size: formats.find(({ name }) => name === "wide")!.size }
const standard = { theme, size: formats.find(({ name }) => name === "standard")!.size }

function refusal(name: string, props: object): BlockPropertyError {
  try {
    block(name, props, { ...wide, room: {} })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`${name} drew`)
}

const quarters = (count: number) => Array.from({ length: count }, (_, at) => [`Q${String(at + 1)}`, (at % 17) + 3])
const steps = (count: number) =>
  Array.from({ length: count }, (_, at) => [`Step ${String(at + 1)}`, (at % 2 === 0 ? 1 : -1) * ((at % 7) + 2)])

describe("column and waterfall refuse category labels that touch", () => {
  it("refuses a column whose quarter names touch", () => {
    const error = refusal("column", { rows: quarters(36), focus: "" })
    expect(error.field).toBe("box")
    expect(error.message).toContain('"Name: Q10" touches "Name: Q11"')
  })

  it("refuses a waterfall whose step names touch", () => {
    expect(refusal("waterfall", { steps: steps(33) }).message).toMatch(/"Name: Step \d+" touches "Name: Step \d+"/u)
  })

  it("still draws a column whose names keep apart", () => {
    expect(block("column", { rows: quarters(30), focus: "" }, { ...wide, room: {} }).type).toBe("frame")
  })

  it("still draws a 4:3 waterfall whose long first label sits close to the next", () => {
    const props = {
      start: ["Dec 1959", 405],
      steps: [
        ["Jan", 12],
        ["Feb", -26],
        ["Mar", 28],
        ["Apr", 42],
        ["May", 11],
        ["Jun", 63],
        ["Jul", 87],
        ["Aug", -16],
        ["Sep", -98],
      ],
      end: "Sep 1960",
    }
    expect(block("waterfall", props, { ...standard, room: {} }).type).toBe("frame")
  })
})

describe("in House, period charts refuse period names that touch as Plex paints them", () => {
  const house = { theme: style("house")!.theme, size: wide.size }
  const years = (count: number) => Array.from({ length: count }, (_, at) => String(2000 + at))
  const value = (at: number) => 10 + ((at * 37) % 23)
  const cases = [
    {
      name: "line",
      width: 680,
      label: "Period",
      props: { periods: years(10), series: [["Share", years(10).map((_, at) => value(at))]] },
    },
    {
      name: "area",
      width: 760,
      label: "Period",
      props: {
        periods: years(12),
        series: [
          ["Online", years(12).map((_, at) => value(at))],
          ["Store", years(12).map((_, at) => value(at + 3))],
        ],
      },
    },
    {
      name: "stacked-column",
      width: 680,
      label: "Name",
      props: {
        periods: years(10),
        parts: [
          ["Cloud", years(10).map((_, at) => value(at))],
          ["Licence", years(10).map((_, at) => value(at + 5))],
        ],
      },
    },
    {
      name: "column-with-line",
      width: 1040,
      label: "Name",
      props: {
        periods: years(16),
        columns: [["Revenue", years(16).map((_, at) => value(at) * 10)]],
        line: [["Margin", years(16).map((_, at) => value(at + 2))]],
      },
    },
  ]

  it.for(cases)("refuses a $name whose years touch", ({ name, width, label, props }) => {
    let refused: BlockPropertyError | undefined
    try {
      block(name, props, { ...house, room: { w: width, h: 680 } })
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
      refused = error
    }
    expect(refused?.message).toContain(`"${label}: 2000" touches "${label}: 2001"`)
  })
})

describe("in House, period charts refuse names that paint closer than a word space", () => {
  const house = { theme: style("house")!.theme, size: wide.size }
  const periods = Array.from({ length: 9 }, (_, at) => String(2017 + at))
  const props = {
    periods,
    series: [["European cloud providers", [27, 22, 18, 16, 15, 15, 14, 15, 14]]],
    focus: "European cloud providers",
    suffix: "%",
  }
  const draw = (width: number) => block("line", props, { ...house, room: { w: width, h: 680 } })

  it("refuses years that paint 2 px apart and names the box that fits", () => {
    let refused: BlockPropertyError | undefined
    try {
      draw(880)
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
      refused = error
    }
    expect(refused?.message).toContain('"Period: 2017" touches "Period: 2018"')
    const fits = Number(/a box at least (\d+) px wide/u.exec(refused?.message ?? "")?.[1])
    expect(fits).toBeGreaterThan(880)
    expect(draw(fits).type).toBe("frame")
  })
})
