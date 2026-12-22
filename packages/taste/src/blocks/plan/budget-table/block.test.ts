import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, style, formats } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("budget-table", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name")
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
  return { rows: root!.children.map((child) => ({ name: nameOf(child), texts: texts(child) })) }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`budget-table drew ${JSON.stringify(props)}`)
}

const header = ["$ thousand", "2027", "2028"]

describe("the budget table", () => {
  it("adds a total for each cost line and a total row, so the figures always add up", () => {
    const { rows } = drawn({ rows: [header, ["Store fit-out", "1,200", "300"], ["Delivery vans", "600.5", "0"]] })
    expect(rows.map(({ texts }) => texts)).toEqual([
      ["$ thousand", "2027", "2028", "Total"],
      ["Store fit-out", "1,200", "300", "1,500"],
      ["Delivery vans", "600.5", "0", "600.5"],
      ["Total", "1,800.5", "300", "2,100.5"],
    ])
  })

  it("carries an estimate's e into every total it feeds and explains the mark under the table", () => {
    const { rows } = drawn({ rows: [header, ["Store fit-out", "1,200", "300e"], ["Delivery vans", "600", "200"]] })
    expect(rows.at(-2)!.texts).toEqual(["Total", "1,800", "500e", "2,300e"])
    expect(rows.at(-1)).toEqual({ name: "Note", texts: ["Figures marked e are estimates."] })
  })

  it("leaves an unknown figure and every total that needs it empty", () => {
    const { rows } = drawn({ rows: [header, ["Store fit-out", "1,200", ""], ["Delivery vans", "600", "200"]] })
    expect(rows.map(({ texts }) => texts).slice(1)).toEqual([
      ["Store fit-out", "1,200", "", ""],
      ["Delivery vans", "600", "200", "800"],
      ["Total", "1,800", "", ""],
    ])
  })

  it("closes each group of cost lines with its subtotal above the total", () => {
    const { rows } = drawn({
      rows: [header, ["Stores"], ["Fit-out", "100", "50"], ["Crews", "40", "40"], ["Delivery"], ["Vans", "60", "20"]],
    })
    expect(rows.map(({ name }) => name)).toEqual([
      "Header",
      "Group: Stores",
      "Line: Fit-out",
      "Line: Crews",
      "Subtotal: Stores",
      "Group: Delivery",
      "Line: Vans",
      "Subtotal: Delivery",
      "Total",
    ])
    expect(rows[4]!.texts).toEqual(["Subtotal", "140", "90", "230"])
    expect(rows.at(-1)!.texts).toEqual(["Total", "200", "110", "310"])
  })

  it("refuses a missing unit, a table with no period and a figure it cannot read", () => {
    const lines = [
      ["Fit-out", "100", "50"],
      ["Vans", "60", "20"],
    ]
    expect(refusal({ rows: [["", "2027", "2028"], ...lines] }).message).toMatch(/currency and unit/)
    expect(refusal({ rows: [["$ thousand"], ["Fit-out"]] }).message).toMatch(/at least one period/)
    expect(refusal({ rows: [header, ["Fit-out", "40-60", "50"], ["Vans", "60", "20"]] }).message).toMatch(/450e/)
  })

  it("notes one period, seven or more periods, one line and nine lines, and draws them", () => {
    const table = (periods: number, lines: number) => ({
      rows: [
        ["$ thousand", ...Array.from({ length: periods }, (_, at) => String(2027 + at))],
        ...Array.from({ length: lines }, (_, at) => [
          `Line ${String(at + 1)}`,
          ...Array.from({ length: periods }, () => "120"),
        ]),
      ],
    })
    expect(drawnNotes("budget-table", {})).toMatchObject({ notes: [], problems: [] })
    for (const [periods, lines, code, said] of [
      [1, 3, "block-form", "kpi"],
      [7, 3, "block-count", "7 periods"],
      [10, 3, "block-count", "10 periods"],
      [3, 1, "block-form", "column chart"],
      [3, 9, "block-count", "9 cost lines"],
    ] as const)
      expect(drawnNotes("budget-table", table(periods, lines)), said).toMatchObject({
        notes: [{ field: "rows", code, note: expect.stringContaining(said) }],
        problems: [],
      })
    expect(refusal(table(3, 14))).toMatchObject({ field: "box" })
  })
})
