import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, rebuildOf, style, styles, variablesOf } from "../../../index.js"
import { pastLimit } from "../../../testing/past-limit.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "before-and-after")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("before-and-after", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const problems = doom.layoutProblems(fold, grown.slides, estimate, problemRules)
  const nameOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "name")
  const named = (node: doom.Resolved, name: string) => node.children.find((child) => nameOf(child) === name)
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const header = named(root!, "Header")!
  const rows = named(root!, "Rows")!
  return { root: root!, header, rows, named, nameOf, stored, problems }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`before-and-after drew ${JSON.stringify(props)}`)
}

const textOf = (node: doom.Node) => doom.propOf(node, "text")?.chars
const styleOf = (node: doom.Node) => doom.propOf(node, "text")?.style

describe("the before and after block", () => {
  it("rebuilds a block placed when its state headings were named before and after, under their new names", () => {
    const { theme } = style("consulting")!
    const { size } = formats[0]!
    const placed = block("before-and-after", { earlier: "Today", later: "Target 2028" }, { theme, size })
    const origin = (placed.props as { origin: doom.Props["origin"] }).origin
    const { earlier, later, ...kept } = origin.props
    const stored = { ...origin, props: { ...kept, before: earlier!, after: later! } }
    const { next } = rebuildOf(stored, { change: "Shift" }, { theme, size, room: {} })
    expect((next.props as { origin: doom.Props["origin"] }).origin.props).toEqual({
      ...origin.props,
      change: "Shift",
    })
  })

  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("heads two panels of one width, the earlier state left, with the aspect names in a column outside them", () => {
    const { header, rows, named, nameOf, stored } = drawn({})
    expect(header.children.map(nameOf)).toEqual(["Before", "After", "Change"])
    const before = named(header, "Before")!
    const after = named(header, "After")!
    expect(before.box.x).toBeLessThan(after.box.x)
    expect(before.box.w).toBe(after.box.w)
    expect(textOf(stored(before.children[0]!))).toBe("Field service today")
    expect(textOf(stored(after.children[0]!))).toBe("Field service, target 2028")
    const [first] = rows.children
    expect(first!.children.map(nameOf)).toEqual([
      "Dispatch aspect",
      "Dispatch before",
      "Dispatch after",
      "Dispatch change",
      "Dispatch arrow",
    ])
    const names = rows.children.map((row) => named(row, `${nameOf(row)!} aspect`)!)
    expect(new Set(names.map(({ box }) => box.x)).size).toBe(1)
    for (const row of rows.children) {
      const name = named(row, `${nameOf(row)!} aspect`)!
      const panel = named(row, `${nameOf(row)!} before`)!
      expect(row.box.y + name.box.y + name.children[0]!.box.y).toBe(
        row.box.y + panel.box.y + named(panel, "Words")!.box.y,
      )
      expect(styleOf(stored(name.children[0]!))).toBe(styleOf(stored(named(panel, "Words")!)))
    }
    const panel = named(first!, "Dispatch before")!
    expect([panel.box.x, panel.box.w]).toEqual([before.box.x, before.box.w])
    expect(named(first!, "Dispatch aspect")!.box.x).toBeLessThan(before.box.x)
  })

  it("holds the gutter between the panels inside the measured range, and narrows it in a narrower box", () => {
    const share = (w?: number) => {
      const { header, named } = drawn({}, "consulting", formats[0]!, w)
      const before = named(header, "Before")!
      const after = named(header, "After")!
      const gap = after.box.x - (before.box.x + before.box.w)
      return { gap, share: (gap / (after.box.x + after.box.w - before.box.x)) * 100 }
    }
    const wide = share()
    const narrow = share(least)
    for (const { share: found } of [wide, narrow]) {
      expect(found).toBeGreaterThan(1.9)
      expect(found).toBeLessThan(12.4)
    }
    expect(narrow.gap).toBeLessThan(wide.gap)
  })

  it("pairs each aspect on one line, the arrow joining its two panels inside the gutter", () => {
    const { rows, named, nameOf, stored } = drawn({})
    const gap = Number(variablesOf(style("consulting")!.theme, formats[0]!.size)["part.arrow.gap"])
    expect(gap).toBeGreaterThan(0)
    expect(rows.children.map(nameOf)).toEqual(["Dispatch", "First visits", "Van stock", "Jobs a day"])
    for (const row of rows.children) {
      const name = nameOf(row)!
      const before = named(row, `${name} before`)!
      const after = named(row, `${name} after`)!
      expect(before.box.y).toBe(after.box.y)
      expect(before.box.h).toBe(after.box.h)
      const arrow = named(row, `${name} arrow`)!
      const line = doom.propOf(stored(arrow), "geometry")!
      expect(line.kind).toBe("line")
      expect(arrow.box.x).toBeCloseTo(before.box.x + before.box.w + gap, 6)
      expect(arrow.box.x + arrow.box.w).toBeCloseTo(after.box.x - gap, 6)
      expect(doom.propOf(stored(arrow), "bound")).toMatchObject({ "geometry.gap": "part.arrow.gap" })
    }
  })

  it("writes the change in its own column outside both panels, on the row's first baseline", () => {
    const { rows, named, nameOf, stored } = drawn({})
    const changes = rows.children.map((row) => textOf(stored(named(row, `${nameOf(row)!} change`)!.children[0]!)))
    const edges = rows.children.map((row) => {
      const amount = named(row, `${nameOf(row)!} change`)!.children[0]!
      return Math.round(amount.box.x + amount.box.w)
    })
    expect(new Set(edges).size).toBe(1)
    expect(changes).toEqual(["Same day", "+24\u00a0pts", "−18% of stock", "+1.5 jobs"])
    for (const row of rows.children) {
      const name = nameOf(row)!
      const after = named(row, `${name} after`)!
      const change = named(row, `${name} change`)!
      expect(change.box.x).toBeGreaterThanOrEqual(after.box.x + after.box.w)
      const words = named(after, "Words")!
      const amount = change.children[0]!
      expect(row.box.y + after.box.y + words.box.y).toBe(row.box.y + change.box.y + amount.box.y)
      expect(styleOf(stored(amount))).toBe(styleOf(stored(words)))
    }
  })

  it("heads the change column only where a row has a change, set to the right edge its amounts share, and leaves a missing change empty", () => {
    const { header, rows, named, nameOf, stored } = drawn({
      aspects: [
        { name: "Cover", before: "Nine regional teams", after: "One national team", change: "" },
        { name: "Cost", before: "$6.2M a year", after: "$4.1M a year", change: "−34% of cost" },
      ],
    })
    expect(header.children.map(nameOf)).toEqual(["Before", "After", "Change"])
    const heading = named(header, "Change")!.children[0]!
    expect(textOf(stored(heading))).toBe("Change")
    expect(named(rows.children[0]!, "Cover change")).toBeUndefined()
    const amounts = [named(rows.children[1]!, "Cost change")!.children[0]!]
    expect(amounts.map((amount) => textOf(stored(amount)))).toEqual(["−34% of cost"])
    const alignOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.paras[0]?.align
    expect([heading, ...amounts].map(alignOf)).toEqual(["right", "right"])
    expect(new Set([heading, ...amounts].map(({ box }) => Math.round(box.x + box.w))).size).toBe(1)
    const none = drawn({
      aspects: [
        { name: "Cover", before: "Nine regional teams", after: "One national team", change: "" },
        { name: "Cost", before: "$6.2M a year", after: "$4.1M a year", change: "" },
      ],
    })
    expect(none.header.children.map(none.nameOf)).toEqual(["Before", "After"])
    const after = none.named(none.rows.children[0]!, "Cover after")!
    expect(after.box.x + after.box.w).toBeCloseTo(none.rows.box.w, 0)
  })

  it("leaves a missing state's panel empty and prints no stand-in in its place", () => {
    const { rows, named, nameOf, stored } = drawn({
      aspects: [
        { name: "Cover", before: "Nine regional teams", after: "", change: "" },
        { name: "Cost", before: "", after: "$4.1M a year", change: "" },
      ],
    })
    const said = (row: doom.Resolved, panel: string) => {
      const words = named(named(row, `${nameOf(row)!} ${panel}`)!, "Words")
      return words === undefined ? "" : textOf(stored(words))
    }
    expect(rows.children.map((row) => [said(row, "before"), said(row, "after")])).toEqual([
      ["Nine regional teams", ""],
      ["", "$4.1M a year"],
    ])
  })

  it("refuses an aspect with no name and more aspects than the body holds", () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, at) => ({
        name: `Aspect ${String(at + 1)}`,
        before: "Today it is done by hand in each region",
        after: "One national team does it in one system",
        change: "",
      }))
    expect(refusal({ aspects: [{ name: " ", before: "$6M", after: "$4M", change: "" }] }).message).toMatch(
      /has no name/,
    )
    const tall = refusal({
      aspects: many(5).map((aspect) => ({
        ...aspect,
        before: "Nine regional teams keep their own records, counted by hand every quarter and reconciled late",
        after: "One national team keeps one record, counted on arrival and reconciled the same week every month",
      })),
    })
    expect(tall).toMatchObject({ field: "box" })
    expect(tall.message).toMatch(/a slide's body holds 680 px\. .*split them across slides/)
  })

  it("notes one aspect, six, a name used twice and a change with no sign, and draws them", () => {
    const row = (name: string, change = "") => ({ name, before: "$6M", after: "$4M", change })
    const short = (count: number) => Array.from({ length: count }, (_, at) => row(`Cost ${String(at + 1)}`))
    expect(pastLimit("before-and-after", { aspects: short(2) })).toEqual({ notes: [], problems: [] })
    for (const [aspects, said] of [
      [short(1), /^aspects block-count: 1 aspect makes a thin/],
      [short(6), /^aspects block-count: 6 aspects are more than the 5/],
      [[row("Cost"), row("Cost")], /^aspects block-form: two aspects are named "Cost"/],
      [[row("Cost", "2M less"), row("Teams")], /^aspects block-words: the change "2M less" has no sign/],
    ] as const)
      expect(pastLimit("before-and-after", { aspects })).toEqual({ notes: [expect.stringMatching(said)], problems: [] })
  })
})
