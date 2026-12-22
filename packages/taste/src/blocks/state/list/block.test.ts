import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "list")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("list", props, { theme, size: format.size })
  const box = (tree.props as { box: doom.Box }).box
  const placed = {
    ...tree,
    props: {
      ...(tree.props as object),
      box: { ...box, x: Number(variables["layout.margin.side"]), y: 0, w: w ?? box.w },
    },
  }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const nodes = [...grown.doom.nodes.values()]
  const named = (name: string) => nodes.find((node) => doom.propOf(node, "name") === name)
  return { named, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`list drew ${JSON.stringify(props)}`)
}

const itemsOf = (props: object) => doom.propOf(drawn(props).named("Items"), "text")!

describe("the list", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("bullets the items under the heading that introduces them, one paragraph each", () => {
    const { named } = drawn({})
    expect(doom.propOf(named("Heading"), "text")?.chars).toBe("Customers named five frictions in 42\u00a0interviews")
    const { chars, paras } = itemsOf({})
    expect(chars.split("\n")).toHaveLength(5)
    expect(paras.every((para) => para.list === "bullet" && para.level === undefined)).toBe(true)
  })

  it("numbers the items from 1 in the numbered variant, with one level of bulleted sub-points", () => {
    const { chars, paras } = itemsOf({
      marker: "number",
      items: [
        "Procurement\nConsolidate 1,200 suppliers into 300",
        "IT\n- Move the data centre to the cloud",
        "Finance",
      ],
    })
    expect(chars.split("\n")).toEqual([
      "Procurement",
      "Consolidate 1,200 suppliers into 300",
      "IT",
      "Move the data centre to the cloud",
      "Finance",
    ])
    expect(paras.map(({ list, level }) => [list, level ?? 0])).toEqual([
      ["number", 0],
      ["bullet", 1],
      ["number", 0],
      ["bullet", 1],
      ["number", 0],
    ])
    expect(paras.every((para) => para.startAt === undefined)).toBe(true)
  })

  it("marks the sub-points under a bulleted item apart from the items", () => {
    const { theme } = style("consulting")!
    const points = itemsOf({ items: ["Procurement\nFewer suppliers\n- Shorter contracts", "IT"] })
    expect(points.paras.map(({ list, level }) => [list, level ?? 0])).toEqual([
      ["bullet", 0],
      ["bullet", 1],
      ["bullet", 1],
      ["bullet", 0],
    ])
    const marks = estimate(points, theme, 800).lines.map((line) => line.label?.run.text)
    expect(marks[1]).not.toBe(marks[0])
    expect(marks).toEqual([marks[0], marks[1], marks[1], marks[0]])
  })

  it("keeps a bold lead written into an item", () => {
    const { spans } = itemsOf({ items: ["**Security** has two open findings", "**Network** runs at 92% capacity"] })
    expect(spans.filter((span) => span.bold === true)).toHaveLength(2)
  })

  it("drops an empty heading", () => {
    expect(drawn({ heading: "" }).named("Heading")).toBeUndefined()
  })

  it("refuses no items and an empty item", () => {
    expect(refusal({ items: [] })).toMatchObject({
      field: "items",
      message: expect.stringContaining("at least one item"),
    })
    expect(refusal({ items: ["Procurement", "  "] })).toMatchObject({
      field: "items",
      message: expect.stringContaining("empty"),
    })
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("list", {}).notes).toEqual([])
  })

  it.each([
    ["one item", { items: ["Only one"] }, [noted("items", "block-count", "statement block")]],
    [
      "eleven items",
      { items: Array.from({ length: 11 }, (_, at) => `Item ${String(at)}`) },
      [noted("items", "block-count", "11 items")],
    ],
    [
      "a third level",
      { marker: "number", items: ["Procurement\nFewer suppliers\n  - In Europe", "IT"] },
      [noted("items.0", "block-form", '"In Europe" is a third level')],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("list", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it("keeps a third level a level deeper, and reads sub-points indented alike as one level", () => {
    const levels = (items: readonly string[]) => itemsOf({ items }).paras.map(({ level }) => level ?? 0)
    expect(levels(["Procurement\nFewer suppliers\n  - In Europe", "IT"])).toEqual([0, 1, 2, 0])
    expect(levels(["Procurement\n  - Fewer suppliers\n  - Shorter contracts", "IT"])).toEqual([0, 1, 1, 0])
    expect(drawnNotes("list", { items: ["Procurement\n  - Fewer suppliers", "IT"] }).notes).toEqual([])
  })
})
