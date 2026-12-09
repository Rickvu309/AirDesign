import { describe, expect, it } from "vitest"

import { block, BlockPropertyError, formats, style } from "../index.js"

const deck = { theme: style("consulting")!.theme, size: { w: 1920, h: 1080 } }
type Room = { readonly w?: number; readonly h?: number }

function refusal(name: string, props: object, room: Room = {}): BlockPropertyError {
  try {
    block(name, props, { ...deck, room })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`${name} drew`)
}

const draws = (name: string, props: object, room: Room = {}) => {
  try {
    return block(name, props, { ...deck, room }).type === "frame"
  } catch (error) {
    if (error instanceof BlockPropertyError) return false
    throw error
  }
}

const fitCount = (note: string) => Number(/(\d+) of the [\d,]+ \w+ fit this box/u.exec(note)?.[1])
const boxOf = (note: string) => {
  const found = /a box (\d+) x (\d+) px fits all/u.exec(note)
  return found === null ? undefined : { w: Number(found[1]), h: Number(found[2]) }
}

const regions = Array.from({ length: 40 }, (_, at) => [`Region ${String(at + 1)}`, (at % 17) + 3])
const lending = {
  title: "",
  periods: ["2014", "2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024"],
  parts: [
    ["Direct lending", [36, 51, 56, 49, 63, 58, 66, 75, 80, 80, 90]],
    ["Syndicated debt", [64, 49, 44, 51, 37, 42, 34, 25, 20, 20, 10]],
  ],
  focus: "Direct lending",
  suffix: "%",
  variant: "100%",
}
const narrow = { w: 720, h: 620 }
const cells = [
  Array.from({ length: 8 }, (_, column) => `Col ${String(column + 1)}`),
  ...Array.from({ length: 30 }, (_, row) =>
    Array.from({ length: 8 }, (_, column) => (column === 0 ? `Row ${String(row + 1)}` : String(row * column))),
  ),
]

describe("a block whose items do not fit its box says how many fit and what box fits them all", () => {
  it("bar with 40 rows: a count that draws, and one more that does not", () => {
    const error = refusal("bar", { rows: regions, focus: "" })
    expect(error.field).toBe("box")
    const fits = fitCount(error.message)
    expect(fits).toBeGreaterThan(1)
    expect(draws("bar", { rows: regions.slice(0, fits), focus: "" })).toBe(true)
    expect(draws("bar", { rows: regions.slice(0, fits + 1), focus: "" })).toBe(false)
    expect(error.message).toMatch(/no box here fits all 40|a box \d+ x \d+ px fits all 40/u)
  })

  it("table with 31 rows: a count that draws clean", () => {
    const error = refusal("table", { rows: cells })
    const fits = fitCount(error.message)
    expect(fits).toBeGreaterThan(1)
    expect(draws("table", { rows: cells.slice(0, fits) })).toBe(true)
  })

  it("stacked column at 720 px: trims each part's values with its periods", () => {
    const error = refusal("stacked-column", lending, narrow)
    const fits = fitCount(error.message)
    expect(fits).toBeGreaterThan(1)
    const trimmed = {
      ...lending,
      periods: lending.periods.slice(0, fits),
      parts: lending.parts.map(([name, values]) => [name, (values as number[]).slice(0, fits)]),
    }
    expect(draws("stacked-column", trimmed, narrow)).toBe(true)
  })

  it("names a box that draws every item when one fits on the slide", () => {
    const error = refusal("stacked-column", lending, narrow)
    const box = boxOf(error.message)!
    expect(draws("stacked-column", lending, box)).toBe(true)
    expect(box.w).toBeLessThanOrEqual(1680)
  })

  it("column with 40 rows: says the count keeps clear space when one more still draws", () => {
    const quarters = Array.from({ length: 40 }, (_, at) => [`Q${String(at + 1)}`, (at % 17) + 3])
    const error = refusal("column", { rows: quarters, focus: "" })
    const fits = fitCount(error.message)
    expect(draws("column", { rows: quarters.slice(0, fits), focus: "" })).toBe(true)
    expect(error.message).toContain(`${String(fits)} of the 40 rows fit this box with clear space between labels`)
    expect(draws("column", { rows: quarters.slice(0, fits + 1), focus: "" })).toBe(true)
  })
})

describe("column and waterfall refuse category labels that touch", () => {
  it("refuses 33 waterfall steps whose names touch, with a count that draws", () => {
    const steps = Array.from({ length: 33 }, (_, at) => [
      `Step ${String(at + 1)}`,
      (at % 2 === 0 ? 1 : -1) * ((at % 7) + 2),
    ])
    const error = refusal("waterfall", { steps })
    expect(error.message).toMatch(/touches|overlaps/u)
    const fits = fitCount(error.message)
    expect(draws("waterfall", { steps: steps.slice(0, fits) })).toBe(true)
  })

  it("still draws a 4:3 waterfall whose long first label sits close to the next", () => {
    const standard = { theme: deck.theme, size: formats.find(({ name }) => name === "standard")!.size }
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
