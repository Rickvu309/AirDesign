import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const context = { theme: styles[0]!.theme, size: formats[0]!.size }
const draw = (props: object) => JSON.stringify(block("resource-plan", props, context))

it("distinguishes a true zero from an incomplete total and identifies known overload", () => {
  const result = draw({
    periods: ["May", "Jun", "Jul", "Aug"],
    rows: [
      ["Training", [4, 0, null, 1]],
      ["Support", [3, 0, 5, 1]],
    ],
    capacity: [5, null, 10, 8],
  })
  expect(result).toContain('"chars":"0"')
  expect(result).not.toContain("TBD")
  expect(result).toContain('"chars":"↑\u00a07"')
  expect(result).toContain("A total over an empty allocation is left empty.")
})

it("refuses rows without one allocation for each period", () => {
  expect(() =>
    draw({
      rows: [
        ["Training", [1]],
        ["Support", [2]],
      ],
    }),
  ).toThrow(expect.objectContaining({ field: "rows", message: expect.stringContaining("one allocation per period") }))
})

it("fits eight categories across six periods, including a two-line role name", () => {
  const periods = ["Jan 2027", "Feb 2027", "Mar 2027", "Apr 2027", "May 2027", "Jun 2027"]
  const rows = [
    ["Front desk coordinators", [0, 6, 12, 8, 4, 2]],
    ...Array.from({ length: 7 }, (_, at) => [`Role ${String(at + 2)}`, [12, 12, 12, 12, 12, null]]),
  ]
  const tree = block("resource-plan", { periods, rows, capacity: [] }, { ...context, room: { w: 760, h: 628 } })
  const result = JSON.stringify(tree)
  expect(result.match(/"name":"Category: /g)).toHaveLength(8)
  expect(result).toContain("Total demand")
  expect(result).not.toContain('"chars":"Capacity"')
})

it("compares capacity at the precision printed on the table", () => {
  const result = draw({
    periods: ["May", "Jun"],
    rows: [
      ["Training", [0.1, 0]],
      ["Support", [0.2, 0]],
    ],
    capacity: [0.3, 0],
  })
  expect(result).not.toContain("↑")
})

it("compares capacity below total demand and makes bars optional", () => {
  const result = draw({})
  expect(result.indexOf('"name":"Total"')).toBeLessThan(result.indexOf('"name":"Capacity"'))
  expect(result).not.toContain("Demand bars")
  expect(draw({ bars: "show" })).toContain("Demand bars")
})

it("notes seven or more periods and nine or more resource rows, and draws them", () => {
  const plan = (periods: number, rows: number) => ({
    periods: Array.from({ length: periods }, (_, at) => `Wk ${String(at + 1)}`),
    rows: Array.from({ length: rows }, (_, at) => [`Role ${String(at + 1)}`, Array.from({ length: periods }, () => 8)]),
    capacity: [],
  })
  expect(drawnNotes("resource-plan", plan(6, 8))).toMatchObject({ notes: [], problems: [] })
  for (const [periods, rows, field, said] of [
    [7, 2, "periods", "7 periods"],
    [12, 2, "periods", "12 periods"],
    [2, 9, "rows", "9 resource rows"],
    [2, 12, "rows", "12 resource rows"],
  ] as const)
    expect(drawnNotes("resource-plan", plan(periods, rows)), said).toMatchObject({
      notes: [{ field, code: "block-count", note: expect.stringContaining(said) }],
      problems: [],
    })
})
