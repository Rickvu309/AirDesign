import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, style, formats } from "./index.js"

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
  const rows = root!.children.filter((child) => nameOf(child) !== "Heading")
  const rightOf = (row: string, period: string) => {
    const band = rows.find((child) => nameOf(child) === row)!
    const cell = band.children.find((child) => nameOf(child) === period)!
    const value = cell.children.find((child) => nameOf(child) === period)
    return cell.box.x + (value === undefined ? cell.box.w : value.box.x + value.box.w)
  }
  return { rows: rows.map((child) => ({ name: nameOf(child), texts: texts(child) })), rightOf }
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
    const { rows } = drawn({ rows: [header, ["Store fit-out", "1,200", "300"], ["Delivery vans", "600.5", "—"]] })
    expect(rows.map(({ texts }) => texts)).toEqual([
      ["$ thousand", "2027", "2028", "Total"],
      ["Store fit-out", "1,200", "300", "1,500"],
      ["Delivery vans", "600.5", "—", "600.5"],
      ["Total", "1,800.5", "300", "2,100.5"],
    ])
  })

  it("aligns the figures with and without an estimate mark and explains the mark below the table", () => {
    const { rows, rightOf } = drawn({
      rows: [header, ["Store fit-out", "1,200", "300e"], ["Delivery vans", "600", "200"]],
    })
    expect(rows.at(-2)!.texts).toEqual(["Total", "1,800", "500", "e", "2,300", "e"])
    for (const period of ["2028", "Total"]) {
      expect(rightOf("Line: Store fit-out", period)).toBeCloseTo(rightOf("Line: Delivery vans", period))
      expect(rightOf("Total", period)).toBeCloseTo(rightOf("Header", period))
    }
    expect(rows.at(-1)).toEqual({ name: "Note", texts: ["Figures marked e are estimates."] })
  })

  it("prints Not yet costed for an unknown figure and for every total that needs it", () => {
    const { rows } = drawn({ rows: [header, ["Store fit-out", "1,200", ""], ["Delivery vans", "600", "200"]] })
    expect(rows.map(({ texts }) => texts).slice(1)).toEqual([
      ["Store fit-out", "1,200", "Not yet costed", "Not yet costed"],
      ["Delivery vans", "600", "200", "800"],
      ["Total", "1,800", "Not yet costed", "Not yet costed"],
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

  it("refuses a missing unit, one period, seven periods, one line, nine lines and a figure it cannot read", () => {
    const lines = [
      ["Fit-out", "100", "50"],
      ["Vans", "60", "20"],
    ]
    expect(refusal({ rows: [["", "2027", "2028"], ...lines] }).message).toMatch(/currency and unit/)
    expect(
      refusal({
        rows: [
          ["$ thousand", "2027"],
          ["Fit-out", "100"],
          ["Vans", "60"],
        ],
      }).message,
    ).toMatch(/at least two periods/)
    const seven = ["$ thousand", "1", "2", "3", "4", "5", "6", "7"]
    expect(refusal({ rows: [seven, ["Fit-out", "1"], ["Vans", "1"]] }).message).toMatch(/at most six periods/)
    expect(refusal({ rows: [header, ["Fit-out", "100", "50"]] }).message).toMatch(/at least two cost lines/)
    const nine = Array.from({ length: 9 }, (_, at) => [`Line ${String(at + 1)}`, "1", "1"])
    expect(refusal({ rows: [header, ...nine] }).message).toMatch(/at most eight cost lines/)
    expect(refusal({ rows: [header, ["Fit-out", "40-60", "50"], ["Vans", "60", "20"]] }).message).toMatch(/450e/)
  })
})
