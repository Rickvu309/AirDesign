import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { pastLimit } from "../../../testing/past-limit.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "scorecard")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("scorecard", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const problems = doom.layoutProblems(fold, grown.slides, estimate, problemRules)
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name")
  const named = (node: doom.Resolved, name: string) => node.children.find((child) => nameOf(child) === name)
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  return { root: root!, named, nameOf, stored, textOf, problems }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`scorecard drew ${JSON.stringify(props)}`)
}

const rowsOf = (root: doom.Resolved, nameOf: (node: doom.Resolved) => string | undefined) =>
  root.children.filter((child) => nameOf(child) !== "Key" && nameOf(child) !== "Header")

const column = (count: number, items = 3) => [
  ["Initiative", ...Array.from({ length: count }, (_, at) => `Criterion ${String(at + 1)}`)],
  ...Array.from({ length: items }, (_, at) => [
    `Initiative ${String(at + 1)}`,
    ...Array.from({ length: count }, () => "3"),
  ]),
]

describe("the scorecard", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("draws a Harvey ball of filled quarters clockwise from twelve, with a ring over every level", () => {
    const { root, named, nameOf } = drawn({
      rows: [
        ["Initiative", "Value"],
        ["Four", "4"],
        ["Three", "3"],
        ["Two", "2"],
        ["One", "1"],
        ["Zero", "0"],
      ],
    })
    const quarters = rowsOf(root, nameOf).map((row) => {
      const mark = named(named(row, "Value")!, "Rating")!
      return mark.children.map(nameOf)
    })
    expect(quarters).toEqual([
      ["Disc", "Ring"],
      ["First quarter", "Second quarter", "Third quarter", "Ring"],
      ["First quarter", "Second quarter", "Ring"],
      ["First quarter", "Ring"],
      ["Ring"],
    ])
    const first = named(named(rowsOf(root, nameOf)[3]!, "Value")!, "Rating")!
    const [quarter] = first.children
    expect(quarter!.box).toMatchObject({ w: first.box.w / 2, h: first.box.h / 2, x: first.box.w / 2, y: 0 })
  })

  it("keeps every mark on one centre line and one size down a rating column", () => {
    const { root, named, nameOf } = drawn({})
    const marks = rowsOf(root, nameOf).map((row) => {
      const holder = named(row, "Value")!
      const mark = named(holder, "Rating")!
      return { centre: holder.box.x + mark.box.x + mark.box.w / 2, size: mark.box.w }
    })
    expect(new Set(marks.map(({ centre }) => Math.round(centre))).size).toBe(1)
    expect(new Set(marks.map(({ size }) => Math.round(size))).size).toBe(1)
  })

  it("writes Not assessed for an empty rating and Not applicable for n/a, never a level-zero ball", () => {
    const { root, named, nameOf, textOf } = drawn({
      rows: [
        ["Initiative", "Value"],
        ["Rated", "2"],
        ["Blank", ""],
        ["Spared", "n/a"],
      ],
    })
    const said = rowsOf(root, nameOf).map((row) => {
      const mark = named(named(row, "Value")!, "Rating")!
      return textOf(mark) ?? mark.children.map(nameOf).join(" ")
    })
    expect(said).toEqual(["First quarter Second quarter Ring", "Not assessed", "Not applicable"])
  })

  it("spells the scale out once in a key above the first row, in the words the scale gives or the ones given", () => {
    const { root, named, nameOf, textOf } = drawn({})
    expect(nameOf(root.children[0]!)).toBe("Key")
    const key = root.children[0]!
    expect(key.children.map((entry) => textOf(named(entry, "Words")!))).toEqual([
      "Very high",
      "High",
      "Moderate",
      "Low",
      "Very low",
    ])
    expect(key.children.map((entry) => named(entry, "Mark")!.children.length)).toEqual([2, 4, 3, 2, 1])
    const own = drawn({ key: ["Fully met", "Mostly met", "Half met", "Started", "Not started"] })
    expect(own.named(own.root.children[0]!, "Key 1")!.children.map(own.textOf)).toContain("Fully met")
  })

  it("draws status lights from the same signs as the options table, with their own key", () => {
    const { root, named, nameOf, textOf } = drawn({
      scale: "lights",
      rows: [
        ["Workstream", "Status"],
        ["Pricing", "+"],
        ["Billing", "!"],
        ["Migration", "-"],
      ],
    })
    const lights = rowsOf(root, nameOf).map((row) =>
      named(named(row, "Status")!, "Rating")!.children.map(nameOf).join(" "),
    )
    expect(lights).toEqual(["Top Across Foot", "Stem Dot", "Across"])
    expect(root.children[0]!.children.map((entry) => textOf(named(entry, "Words")!))).toEqual([
      "On track",
      "At risk",
      "Off track",
    ])
  })

  it("groups the items under a row that carries only a name, and names its own heading row", () => {
    const { root, named, nameOf, textOf, stored } = drawn({
      rows: [
        ["Measure", "Score"],
        ["Access"],
        ["Waiting time", "3"],
        ["Travel time", "2"],
        ["Outcomes"],
        ["Survival at one year", "4"],
      ],
    })
    const rows = rowsOf(root, nameOf)
    expect(rows.map(nameOf)).toEqual(["Access", "Waiting time", "Travel time", "Outcomes", "Survival at one year"])
    expect(textOf(named(named(rows[0]!, "Measure")!, "Name")!)).toBe("Access")
    expect(named(rows[0]!, "Score")).toBeUndefined()
    const weights = [rows[0]!, rows[1]!].map((row) => doom.propOf(stored(row), "stroke")?.weight)
    expect(weights[0]!).toBeGreaterThan(weights[1]!)
  })

  it("refuses a card with no rating column or no item, and a rating the scale has no mark for", () => {
    expect(refusal({ rows: column(0) })).toMatchObject({ field: "rows" })
    expect(refusal({ rows: [["Initiative", "Value"], ["Growth"]] }).message).toMatch(/every row is a group heading/)
    expect(
      refusal({
        rows: [
          ["Initiative", "Value"],
          ["A", "67%"],
          ["B", "2"],
          ["C", "1"],
        ],
      }).message,
    ).toMatch(/0 to 4/)
    expect(
      refusal({
        scale: "lights",
        rows: [
          ["Initiative", "Value"],
          ["A", "="],
          ["B", "+"],
          ["C", "-"],
        ],
      }).message,
    ).toMatch(/\+, ! or −/u)
  })

  it("refuses more rows than a slide's body holds, naming the room and the fix", () => {
    const rows = Array.from({ length: 10 }, (_, at) => [`Group ${String(at + 1)}`])
    const tall = refusal({
      rows: [
        ["Measure", "Score"],
        ...rows.flatMap((group, at) => [
          group,
          [`First of ${String(at + 1)}`, "3"],
          [`Second of ${String(at + 1)}`, "2"],
        ]),
      ],
    })
    expect(tall).toMatchObject({ field: "box" })
    expect(tall.message).toMatch(/a slide's body holds \d+ px\. .*backup slide/)
  })

  it("notes two items and a fourth criterion, and draws them", () => {
    expect(pastLimit("scorecard", { rows: column(3) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("scorecard", { rows: column(1, 2) })).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 2 rated items make a thin/)],
      problems: [],
    })
    expect(pastLimit("scorecard", { rows: column(4) })).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 4 criteria are more than the 3/)],
      problems: [],
    })
    expect(pastLimit("scorecard", { rows: column(8) })).toEqual({
      notes: [expect.stringMatching(/^rows block-count: 8 criteria/)],
      problems: [],
    })
  })
})
