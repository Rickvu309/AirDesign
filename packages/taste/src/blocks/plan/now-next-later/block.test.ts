import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "now-next-later")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("now-next-later", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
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
  const priorities = (column: doom.Resolved) => column.children[1]!.children[0]!.children
  return { root: root!, columns: root!.children, priorities, nameOf, textOf, stored, problems }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`now-next-later drew ${JSON.stringify(props)}`)
}

const twoColumns = {
  horizons: ["Today", "Mid-term"],
  items: [
    { horizon: "Today", outcome: "Nordic margin held at plan", team: "Commercial", date: "" },
    { horizon: "Mid-term", outcome: "Germany opened at Nordic margins", team: "Stores", date: "" },
  ],
}

describe("the now next later block", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} inside the slide's body with no problems at its own width and at its minimum`, () => {
        const body = Number(variablesOf(style(id)!.theme, format.size)["layout.region.body.h"])
        for (const { root, problems } of [drawn({}, id, format), drawn({}, id, format, least)]) {
          expect(problems).toEqual([])
          expect(root.box.h).toBeLessThanOrEqual(body)
        }
      })

  it("gives each horizon a column of one width, its name as the heading, and its items in one numbered order", () => {
    const { columns, priorities, nameOf, textOf, root, stored } = drawn({})
    expect(columns.map(nameOf)).toEqual(["Horizon: Now", "Horizon: Next", "Horizon: Later"])
    const titles = columns.map((column) => textOf(column.children[0]!))
    expect(titles).toEqual(["Now", "Next", "Later"])
    expect(new Set(columns.map(({ box }) => Math.round(box.w))).size).toBe(1)
    const items = columns.flatMap((column) => priorities(column))
    expect(items.map(nameOf)).toEqual(
      [
        "40 Benelux stores opened",
        "Nordic margin held at plan",
        "Staff covered every peak shift",
        "German online sales started",
        "Online orders doubled in Benelux",
        "Germany opened at Nordic margins",
      ].map((outcome) => `Item: ${outcome}`),
    )
    expect(columns.map((column) => priorities(column).length)).toEqual([3, 2, 1])
    const numbers = items.map((item) => doom.propOf(stored(item.children[0]!), "text")?.paras[0]?.startAt)
    expect(numbers).toEqual([undefined, 2, 3, 4, 5, 6])
    const outcomes = items.map((item) => textOf(item.children[0]!))
    expect(outcomes.filter((outcome) => !/ \S+$/.test(outcome))).toEqual([])
    const gaps = columns.slice(1).map((column, at) => column.box.x - (columns[at]!.box.x + columns[at]!.box.w))
    expect(new Set(gaps)).toEqual(new Set([48]))
    expect(root.box.w).toBe(1680)
  })

  it("names the owning team on every item, and prints a committed date as a second tag", () => {
    const { columns, priorities, textOf } = drawn({})
    const tags = columns.flatMap((column) =>
      priorities(column).map((item) => item.children[1]!.children.map((tag) => textOf(tag))),
    )
    expect(tags).toEqual([["Stores"], ["Commercial"], ["People"], ["Commercial"], ["Digital"], ["Stores"]])
    const committed = drawn({
      ...twoColumns,
      items: [
        { ...twoColumns.items[0]!, date: "Board, Dec 2027" },
        twoColumns.items[1]!,
        { horizon: "Mid-term", outcome: "City orders delivered same day", team: "Supply chain", date: "" },
      ],
    })
    const dated = committed.priorities(committed.columns[0]!)[0]!
    expect(dated.children[1]!.children.map(committed.nameOf)).toEqual(["Team", "Date"])
    expect(dated.children[1]!.children.map(committed.textOf)).toEqual(["Commercial", "Board, Dec 2027"])
  })

  it("draws two horizons as two equal columns, and says nothing is planned yet in an empty one", () => {
    const { columns, nameOf } = drawn(twoColumns)
    expect(columns.map(nameOf)).toEqual(["Horizon: Today", "Horizon: Mid-term"])
    expect(new Set(columns.map(({ box }) => Math.round(box.w))).size).toBe(1)
    const empty = drawn({
      ...twoColumns,
      horizons: ["Today", "Mid-term", "Later"],
    })
    const last = empty.priorities(empty.columns[2]!)
    expect(last.map(empty.nameOf)).toEqual(["Empty"])
    expect(empty.textOf(last[0]!)).toBe("Nothing planned\u00a0yet")
  })

  it("refuses items that run past the slide's body in the box it is placed in, though they fit the full width", () => {
    const long = "Benelux shoppers reached online with next-day delivery"
    const full = {
      items: ["Now", "Next", "Later"].flatMap((horizon) =>
        Array.from({ length: 3 }, (_, at) => ({
          horizon,
          outcome: `${long} ${String(at)}`,
          team: "Digital",
          date: "",
        })),
      ),
    }
    expect(drawn(full).problems).toEqual([])
    let crowded: (Error & { field?: string }) | undefined
    try {
      drawn(full, "consulting", formats[0]!, least)
    } catch (error) {
      crowded = error as Error & { field?: string }
    }
    expect(crowded?.field).toBe("box")
    expect(crowded?.message).toContain("a slide's body holds")
  })

  it("refuses an item with no team and an item in no horizon", () => {
    const unowned = refusal({
      ...twoColumns,
      items: [{ horizon: "Today", outcome: "Nordic margin held at plan", team: "", date: "" }],
    })
    expect(unowned).toMatchObject({ field: "items" })
    expect(unowned.message).toMatch(/names no team/)
    expect(refusal({ ...twoColumns, items: [{ ...twoColumns.items[0]!, horizon: "Later" }] })).toMatchObject({
      field: "items",
    })
  })

  it("notes a horizon named for a date, four horizons, six items in a horizon and a mostly dated plan, and draws them", () => {
    const item = (horizon: string, at = 0) => ({
      horizon,
      outcome: `Outcome ${String(at + 1)} in place`,
      team: "Stores",
      date: "",
    })
    const horizons = ["Now", "Next", "Later", "Someday"]
    expect(drawnNotes("now-next-later", {})).toMatchObject({ notes: [], problems: [] })
    for (const [props, field, code, said] of [
      [{ horizons: ["Q1 2027", "Mid-term"], items: [item("Q1 2027")] }, "horizons", "block-form", "reads as a date"],
      [{ horizons, items: horizons.map(item) }, "horizons", "block-count", "4 horizons"],
      [{ items: Array.from({ length: 6 }, (_, at) => item("Now", at)) }, "items", "block-count", "6 items"],
      [{ items: [{ ...item("Now"), date: "Dec 2027" }] }, "items", "block-form", "roadmap"],
    ] as const)
      expect(drawnNotes("now-next-later", props), said).toMatchObject({
        notes: [{ field, code, note: expect.stringContaining(said) }],
        problems: [],
      })
  })
})
