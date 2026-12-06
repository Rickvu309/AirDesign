import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "./index.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "checklist")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("checklist", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const problems = doom.layoutProblems(fold, grown.slides, estimate, problemRules)
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name") ?? ""
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars ?? ""
  const groups = root!.children.filter((child) => nameOf(child).startsWith("Group: "))
  const rows = groups.flatMap((group) => {
    const list = group.children.find((child) => nameOf(child) === "Checks") ?? group
    return list.children.filter((child) => nameOf(child).startsWith("Check: ")).map((child) => ({ child, group, list }))
  })
  const markLeft = ({ child, group, list }: (typeof rows)[number]) => {
    const mark = child.children[0]!
    return group.box.x + (list === group ? 0 : list.box.x) + child.box.x + mark.box.x + mark.children[0]!.box.x
  }
  return {
    root: root!,
    groups,
    rows: rows.map(({ child }) => child),
    markLeft,
    marks: rows,
    nameOf,
    textOf,
    stored,
    problems,
  }
}

const refusal = (props: object, w?: number) => {
  try {
    drawn(props, "consulting", formats[0], w)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`checklist drew ${JSON.stringify(props)}`)
}

const two = {
  items: [
    { group: "", check: "Sign the two staffing agencies", state: "done" },
    { group: "", check: "Train the store managers", state: "to do" },
  ],
}

describe("the checklist", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("stays inside the slide's body at its own width and at its minimum in every style and format", () => {
    for (const format of formats)
      for (const { id, theme } of styles) {
        const body = Number(variablesOf(theme, format.size)["layout.region.body.h"])
        for (const w of [undefined, least])
          expect(drawn({}, id, format, w).root.box.h, `${id} ${format.name} ${String(w)}`).toBeLessThanOrEqual(body)
      }
  })

  it("refuses items that fit its own width but run past the body in the narrower box it is placed in", () => {
    const items = Array.from({ length: 7 }, (_, at) => ({
      group: at < 4 ? "Before opening" : "During opening week",
      check: `Confirm item ${String(at + 1)} with the regional store teams`,
      state: "to do",
    }))
    expect(drawn({ items }).problems).toEqual([])
    const narrow = refusal({ items }, least)
    expect(narrow).toMatchObject({ field: "box" })
    expect(narrow.message).toMatch(/a stage to a slide/)
  })

  it("heads each group and gives every item a box of its own, all in one column", () => {
    const { root, groups, rows, marks, markLeft, nameOf, textOf } = drawn({})
    const starts = marks.map(markLeft)
    expect(starts[0]).toBeGreaterThan(0)
    expect(new Set(starts).size).toBe(1)
    const narrow = drawn({}, "consulting", formats[0], least)
    expect(new Set(narrow.marks.map(narrow.markLeft))).toEqual(new Set([0]))
    expect(textOf(root.children[0]!)).toBe("Readiness checklist")
    expect(groups.map(nameOf)).toEqual(["Group: Before opening", "Group: During opening week"])
    expect(groups.map((group) => textOf(group.children[0]!))).toEqual(["Before opening", "During opening week"])
    expect(rows.map(nameOf)).toEqual(
      [
        "Sign two staffing agencies",
        "Agree the opening range",
        "Train the store managers",
        "Fit out the first ten stores",
        "Staff every till at peak",
        "Check stock every morning",
        "Book the regional TV spots",
      ].map((check) => `Check: ${check}`),
    )
  })

  it("ticks what is done, leaves what is to do open, and answers Not applicable in words", () => {
    const { rows, nameOf, textOf } = drawn({})
    const marks = rows.map((each) => each.children[0]!.children[0]!.children.map(nameOf))
    expect(marks).toEqual([["Tick"], ["Tick"], [], [], [], [], ["Dash"]])
    const said = rows.map((each) => each.children[1]!.children.map(textOf))
    expect(said.at(-1)).toEqual(["Book the regional TV spots", "Not applicable"])
    expect(said[2]).toEqual(["Train the store managers"])
  })

  it("keeps the open items darker than the ones already answered", () => {
    const { rows, stored } = drawn({})
    const ink = (at: number) => {
      const words = rows[at]!.children[1]!.children[0]!
      return doom.propOf(stored(words), "text")?.spans[0]?.color
    }
    const marked = (at: number) =>
      doom.propOf(stored(rows[at]!.children[0]!.children[0]!), "bound")?.["strokes.0.color"]
    expect(ink(0)).toEqual({ var: "text2" })
    expect(ink(2)).toBeUndefined()
    expect([marked(0), marked(2), marked(6)]).toEqual([
      "part.tick-box.marked",
      "part.tick-box.open",
      "part.tick-box.marked",
    ])
  })

  it("leaves out the heading for one ungrouped list", () => {
    const { groups, rows, nameOf } = drawn(two)
    expect(groups.map(nameOf)).toEqual(["Group: 1"])
    expect(groups[0]!.children.map(nameOf)).toEqual(two.items.map(({ check }) => `Check: ${check}`))
    expect(rows.length).toBe(2)
  })

  it("refuses an unknown answer, a group of eight, a split group and more items than a body holds", () => {
    const odd = refusal({ items: [{ group: "", check: "Train the store managers", state: "started" }] })
    expect(odd).toMatchObject({ field: "items" })
    expect(odd.message).toMatch(/"to do", "done", "not applicable"/)
    const many = (count: number, group = "Before opening") =>
      Array.from({ length: count }, (_, at) => ({ group, check: `Check number ${String(at + 1)}`, state: "to do" }))
    const full = refusal({ items: many(8) })
    expect(full).toMatchObject({ field: "items" })
    expect(full.message).toMatch(/at most seven/)
    const split = refusal({
      items: [...many(2), ...many(1, "Opening week"), ...many(1)],
    })
    expect(split.message).toMatch(/one group after another/)
    const tall = refusal({ items: [...many(7), ...many(7, "Opening week"), ...many(6, "First month")] })
    expect(tall).toMatchObject({ field: "box" })
    expect(tall.message).toMatch(/a stage to a slide/)
  })
})
