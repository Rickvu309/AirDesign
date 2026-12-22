import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, fitMeasure, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { pastLimit } from "../../../testing/past-limit.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "options-table")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("options-table", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const problems = doom.layoutProblems(fold, grown.slides, estimate, problemRules)
  const named = (node: doom.Resolved, name: string): doom.Resolved | undefined =>
    node.children.find((child) => doom.propOf(fold.nodes.get(child.id as doom.NodeId), "name") === name)
  const nameOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "name")
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  return { root: root!, rows: root!, named, nameOf, stored, problems }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`options-table drew ${JSON.stringify(props)}`)
}

const textOf = (node: doom.Node) => doom.propOf(node, "text")

const options = (count: number) => [
  ["Criterion", ...Array.from({ length: count }, (_, at) => `Option ${String(at + 1)}`)],
  ["Cost", ...Array.from({ length: count }, () => "$1M")],
]

describe("the options table", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("puts the options in columns of one width, and gives the criteria a fifth of the table, or an option's width beside two options", () => {
    const { rows, nameOf } = drawn({})
    const [header, ...body] = rows.children
    expect(header!.children.map(nameOf)).toEqual([
      "Highlight",
      "Criterion",
      "Build in-house",
      "Buy a platform",
      "Partner",
    ])
    expect(body.map(nameOf)).toEqual([
      "Cost over five years",
      "Time to launch",
      "Customer data",
      "Control of the roadmap",
      "Delivery risk",
    ])
    const [, criteria, ...options] = header!.children.map((cell) => cell.box.w)
    expect(new Set(options.map(Math.round)).size).toBe(1)
    const share = criteria! / rows.box.w
    expect(share).toBeGreaterThan(0.2)
    expect(share).toBeLessThan(0.24)
    const two = drawn({
      rows: [
        ["Criterion", "Subdivision", "Department"],
        ["Accountability", "+ One owner", "- Two owners"],
      ],
      focus: "",
    })
    const [lead] = two.rows.children[0]!.children
    expect(lead!.box.w / two.rows.box.w).toBeCloseTo(0.85 / 2.85, 2)
  })

  it("draws a mark of each entry line's sign before its words, in the status colour bound to the mark's setting", () => {
    const { rows, named, nameOf, stored } = drawn({
      rows: [
        ["Criterion", "Build", "Buy"],
        ["Cost", "+ $3.9M", "− $6.2M"],
        ["Risk", "! Medium: one migration", "= Same as today"],
      ],
      focus: "",
    })
    const entry = (row: number, column: string) => named(rows.children[row]!, column)!
    const marks = [entry(1, "Build"), entry(1, "Buy"), entry(2, "Build"), entry(2, "Buy")].map((cell) => {
      const [item] = cell.children
      const [mark, words] = item!.children
      const [sign] = mark!.children
      return {
        glyph: sign!.children.map(nameOf).join(" "),
        said: textOf(stored(words!))!.chars,
        bound: doom.propOf(stored(sign!), "bound"),
      }
    })
    expect(marks.map(({ glyph, said }) => [glyph, said])).toEqual([
      ["Top Across Foot", "$3.9M"],
      ["Across", "$6.2M"],
      ["Stem Dot", "Medium: one migration"],
      ["Upper Lower", "Same as today"],
    ])
    expect(marks.map(({ bound }) => bound?.["fills.0.color"])).toEqual([
      "part.status-mark.positive",
      "part.status-mark.negative",
      "part.status-mark.caution",
      "part.status-mark.neutral",
    ])
  })

  it("lists an entry's lines as items, each with its own mark, and writes Not assessed where an entry is empty", () => {
    const { rows, named, nameOf, stored } = drawn({
      rows: [
        ["Criterion", "Build", "Buy"],
        ["Talent", "+ Hiring is easier\n- Competes for budget", ""],
      ],
      focus: "",
    })
    const items = named(rows.children[1]!, "Build")!.children
    const said = (layer: doom.Resolved) =>
      textOf(stored(layer))?.chars ?? layer.children[0]!.children.map(nameOf).join(" ")
    expect(items.map((item) => item.children.map(said))).toEqual([
      ["Top Across Foot", "Hiring is easier"],
      ["Across", "Competes for budget"],
    ])
    const [missing] = named(rows.children[1]!, "Buy")!.children
    expect(missing!.children.map((layer) => textOf(stored(layer))!.chars)).toEqual(["Not assessed"])
  })

  it("highlights the recommended option's column from its tag to the last row, between the rules, and nothing when no option is picked", () => {
    const { rows, named, nameOf, stored } = drawn({})
    const bands = rows.children.map((row) => {
      const band = named(row, "Highlight")!
      expect(band.box).toEqual(named(row, "Buy a platform")!.box)
      return { top: row.box.y + band.box.y, bottom: row.box.y + band.box.y + band.box.h }
    })
    const corners = rows.children.map((row) => doom.propOf(stored(named(row, "Highlight")!), "radius"))
    expect(corners).toEqual([
      [4, 4, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 4, 4],
    ])
    const rules = rows.children.map((row) => doom.propOf(stored(row), "stroke")?.weight ?? 0)
    bands.slice(1).forEach(({ top }, at) => expect(top - bands[at]!.bottom).toBe(rules[at]))
    const pick = named(rows.children[0]!, "Buy a platform")!
    expect(pick.children.map(nameOf)).toEqual(["Tag", "Name"])
    expect(textOf(stored(pick.children[0]!))!.chars).toBe("Recommended")
    const open = drawn({ focus: "" })
    expect(
      open.rows.children.flatMap((row) => row.children.map(open.nameOf)).filter((name) => name === "Highlight"),
    ).toEqual([])
    expect(open.named(open.rows.children[0]!, "Buy a platform")!.children.map(open.nameOf)).toEqual(["Name"])
  })

  it("refuses no option, a focus that names no option, and more criteria than the body holds", () => {
    expect(refusal({ rows: options(0), focus: "" })).toMatchObject({ field: "rows" })
    expect(refusal({ focus: "Cost over five years" })).toMatchObject({ field: "focus" })
    const criteria = Array.from({ length: 20 }, (_, at) => [`Criterion ${String(at + 1)}`, "+ Yes", "- No"])
    const tall = refusal({ rows: [["Criterion", "Build", "Buy"], ...criteria], focus: "" })
    expect(tall).toMatchObject({ field: "box" })
    expect(tall.message).toMatch(/Keep the criteria that decide on this slide/)
  })
})

it("notes one option and a sixth, and draws them", () => {
  expect(pastLimit("options-table", { rows: options(5), focus: "" })).toEqual({ notes: [], problems: [] })
  for (const [count, said] of [
    [1, /^rows block-count: 1 option leaves nothing/],
    [6, /^rows block-count: 6 options are more than the 5/],
    [9, /^rows block-count: 9 options/],
  ] as const)
    expect(pastLimit("options-table", { rows: options(count), focus: "" })).toEqual({
      notes: [expect.stringMatching(said)],
      problems: [],
    })
})

it("keeps room for the Recommended tag on a sixth option", () => {
  expect(pastLimit("options-table", { rows: options(6), focus: "Option 2" })).toEqual({
    notes: [expect.stringMatching(/^rows block-count: 6 options/)],
    problems: [],
  })
})

it("draws a four-option table an agent was refused for, now that its words are measured as House paints them", () => {
  const { theme } = style("house")!
  const format = formats[0]!
  const variables = variablesOf(theme, format.size)
  const rows = [
    [
      "Criterion",
      "Owner-surrendered puppy",
      "Owner-surrendered adult dog (excluding puppies)",
      "Over-the-counter stray",
    ],
    [
      "Risk of transferring an owned animal",
      "+ No or minimal risk of being reclaimed as a lost dog",
      "+ No or minimal risk of being reclaimed as a lost dog",
      "− Turned-in strays are potentially lost or escaped; high risk of being reclaimed as a lost dog",
    ],
    [
      "Potential for adoption",
      "+ Perceived as easier to adopt; more likely to be accepted by partners",
      "! Varies widely with health status and age",
      "− Potentially roaming or feral, with little previous vet care; likely needs significant vet care before adoption",
    ],
    [
      "Overall prioritization",
      "+ Prioritize healthy and treatable dogs for rapid redirection",
      "+ Prioritize healthy dogs for rapid redirection",
      "− Do not prioritize for rapid redirection",
    ],
  ]
  const w = Number(variables["layout.region.body.w"])
  const tree = block("options-table", { rows, focus: "" }, { theme, size: format.size, room: { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const grown = doom.doomFromTree({
    theme,
    size: format.size,
    slides: [{ children: [{ ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w } } }] }],
  })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, fitMeasure)
  expect(root!.box.h).toBeLessThanOrEqual(Number(variables["layout.region.body.h"]))
  expect(doom.layoutProblems(grown.doom, grown.slides, fitMeasure, problemRules)).toEqual([])
})

it("draws in a font the served widths do not hold, fitting it by the estimate as before", () => {
  const house = style("house")!.theme
  const theme = { ...house, fonts: { heading: "Grotesk Nobody Serves", body: "Grotesk Nobody Serves" } }
  expect(() => block("options-table", {}, { theme, size: formats[0]!.size })).not.toThrow()
})
