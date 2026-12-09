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
