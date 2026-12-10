import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"

const estimate = doom.measureWith({})

type Room = { readonly w?: number }

function drawn(name: string, props: object, look = "consulting", format = formats[0]!, room: Room = {}) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block(name, props, { theme, size: format.size, room })
  const box = { ...(tree.props as { box: doom.Box }).box, x: 0, y: 0 }
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: room.w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const root = doom.childrenOf(fold, grown.slides[0]!)[0]!
  const rows = doom.childrenOf(fold, root.id)
  const cells = rows.map((row) => doom.childrenOf(fold, row.id))
  const problems = doom.layoutProblems(fold, grown.slides, estimate, problemRules)
  return { fold, root, rows, cells, problems, variables }
}

const text = (node: doom.Node) => doom.propOf(node, "text")!
const refusal = (name: string, props: object) => {
  try {
    drawn(name, props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

describe("the table blocks", () => {
  it("places the exhibit headline above the column headings", () => {
    const { rows, problems } = drawn("table", sampleOf("table"))
    expect(doom.propOf(rows[0]!, "name")).toBe("Title")
    expect(text(rows[0]!).chars).toBe("Enterprise accounts for 37% of FY26 revenue")
    expect(doom.propOf(rows[1]!, "name")).toBe("Header")
    expect(problems).toEqual([])
  })

  for (const name of ["table", "plan-table"])
    for (const format of formats)
      for (const { id } of styles)
        it(`draws ${name} in ${id} / ${format.name} with no problems at its width and half of it`, () => {
          const variables = variablesOf(style(id)!.theme, format.size)
          const w = Number(variables["layout.region.body.w"])
          for (const room of [{}, { w: w / 2 }]) expect(drawn(name, {}, id, format, room).problems).toEqual([])
        })

  it("heads the columns in label, rules the header and the total, and right-aligns the numbers", () => {
    const { rows, cells } = drawn("table", {})
    const [header, ...body] = cells
    expect(rows.map((row) => doom.propOf(row, "name"))).toEqual([
      "Header",
      "Enterprise",
      "Mid-market",
      "Small business",
      "Partners",
      "Public sector",
      "Online",
      "Total",
    ])
    expect(header!.map((cell) => text(cell).style)).toEqual(["label", "label", "label", "label"])
    expect(text(header![0]!)).toMatchObject({ alignV: "bottom", spans: [{ color: { var: "text2" } }] })
    expect(text(header![1]!).paras).toEqual([{ align: "right", wrap: "pretty" }])
    expect(text(body[0]![0]!)).toMatchObject({ style: "body2", spans: [{ bold: true }], paras: [{}] })
    expect(text(body[0]![1]!)).toMatchObject({ spans: [{ figures: "tabular" }], paras: [{ align: "right" }] })
    expect(text(body.at(-1)![2]!).spans).toMatchObject([{ bold: true, figures: "tabular" }])
    const rules = rows.map((row) => doom.propOf(row, "stroke")?.sides)
    expect(rules).toEqual([{ b: 2 }, { b: 1 }, { b: 1 }, { b: 1 }, { b: 1 }, { b: 1 }, undefined, { t: 2 }])
  })

  it.each([
    ["consulting", { var: "text", tint: 0.85 }],
    ["technical", { var: "text", tint: 0.8 }],
    ["editorial", { var: "text", tint: 0.8 }],
    ["midnight", { var: "background2", tint: 0.12 }],
  ])("rules the header in text and the rows of a %s table as a hairline in the style's rule colour", (look, rule) => {
    const { rows } = drawn("table", {}, look)
    expect(doom.propOf(rows[0]!, "strokes")).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(doom.propOf(rows[1]!, "strokes")).toEqual([{ kind: "solid", color: rule }])
    expect(doom.propOf(rows[1]!, "bound")).toMatchObject({
      "stroke.weight": "part.row.weight",
      "strokes.0.color": "part.row.color",
    })
  })

  it("marks the focus row, or the focus column, in the accent and nothing else", () => {
    const accent = (cell: doom.Node) => text(cell).spans[0]?.color as { var?: string } | undefined
    const byRow = drawn("table", { focus: "Online" }).cells
    expect(byRow.flatMap((row, at) => row.filter((cell) => accent(cell)?.var === "accent1").map(() => at))).toEqual([
      6, 6, 6, 6,
    ])
    const byColumn = drawn("table", { focus: "Growth, %" }).cells
    expect(byColumn.flatMap((row) => row.flatMap((cell, at) => (accent(cell)?.var === "accent1" ? [at] : [])))).toEqual(
      Array.from({ length: 8 }, () => 3),
    )
  })

  it("draws two rows, a missing value as an empty cell, and long names wrapped inside the label column", () => {
    const two = drawn("table", {
      rows: [
        ["Region", "Sales"],
        ["North", ""],
      ],
    })
    expect(two.problems).toEqual([])
    expect(text(two.cells[1]![1]!).chars).toBe("")
    const long = "Northern and Central European enterprise accounts"
    const wrapped = drawn("table", {
      rows: [
        ["Segment", "FY26, $M"],
        [long, "18.6"],
        ["Online", "2.6"],
      ],
      widths: [1, 2],
    })
    expect(wrapped.problems).toEqual([])
    expect(text(wrapped.cells[1]![0]!).chars).toBe(long)
  })

  it("refuses twenty rows that do not fit a slide's body, and props that name nothing", () => {
    const rows = [["Region", "Sales"], ...Array.from({ length: 20 }, (_, at) => [`Region ${String(at + 1)}`, "4.2"])]
    const tall = refusal("table", { rows })
    expect(tall).toMatchObject({ field: "box" })
    expect(tall.message).toMatch(
      /^table: at \d+ px wide this needs \d+ px of height and a slide's body holds 680 px\. .*Keep the rows/,
    )
    expect(refusal("table", { widths: [1, 2] })).toMatchObject({ field: "widths" })
    expect(refusal("table", { focus: "Nowhere" })).toMatchObject({ field: "focus" })
    expect(refusal("plan-table", { rows: [["Question"]] })).toMatchObject({ field: "rows" })
  })

  it("gives a column of sentences as many shares as the short columns together, and one more", () => {
    const columns = (props: object) => doom.propOf(drawn("plan-table", props).rows[1]!, "layout")
    expect(columns({})).toMatchObject({ columns: [{ fr: 3 }, { fr: 1 }, { fr: 1 }] })
    const questions = [
      ["Question", "Hypothesis", "Analysis", "Source", "Owner"],
      [
        "Is Benelux demand big enough?",
        "Yes: 40 stores reach $2M each",
        "Size demand by city",
        "Eurostat, Nordic store data",
        "Ana",
      ],
    ]
    expect(columns({ rows: questions })).toMatchObject({
      columns: [{ fr: 2 }, { fr: 2 }, { fr: 2 }, { fr: 2 }, { fr: 1 }],
    })
    expect(columns({ rows: questions, widths: [3, 3, 3, 2.4, 1.2] })).toMatchObject({
      columns: [{ fr: 3 }, { fr: 3 }, { fr: 3 }, { fr: 2.4 }, { fr: 1.2 }],
    })
    expect(doom.propOf(drawn("table", {}).rows[0]!, "layout")).toMatchObject({
      columns: [{ fr: 1.5 }, { fr: 1 }, { fr: 1 }, { fr: 1 }],
    })
  })
})
