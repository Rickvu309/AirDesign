import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "./index.js"
import { layersOf } from "./testing/layers.js"
import { measures } from "./testing/measures/index.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "decisions-needed")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("decisions-needed", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at =
    w === undefined
      ? { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
      : { x: 0, y: 0 }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const problems = doom.layoutProblems(fold, grown.slides, estimate, problemRules)
  const nameOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "name") ?? ""
  const wordsOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "text")?.chars ?? ""
  const named = (node: doom.Resolved, name: string) => node.children.find((child) => nameOf(child) === name)
  const flat = (node: doom.Resolved): readonly doom.Resolved[] => [node, ...node.children.flatMap(flat)]
  return { root: root!, nameOf, wordsOf, named, flat, problems }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`decisions-needed drew ${JSON.stringify(props)}`)
}
const bodyHeight = (look: string, format: (typeof formats)[number]) =>
  Number(variablesOf(style(look)!.theme, format.size)["layout.region.body.h"])

const decision = (over: object = {}) => ({
  decision: "Fund the launch",
  options: "+ $14M for 40 stores\n$9M for 25 stores",
  decides: "Board",
  date: "26 Feb 2027",
  ...over,
})
const many = (count: number) =>
  Array.from({ length: count }, (_, at) => decision({ decision: `Fund market ${String(at + 1)}` }))

describe("decisions needed", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and inside the body at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        const narrowest = drawn({}, id, format, least)
        expect(narrowest.problems).toEqual([])
        expect(narrowest.root.box.h).toBeLessThanOrEqual(bodyHeight(id, format))
      })

  it("rules one row per decision under a header naming the decision, options, decider and date", () => {
    const { root, nameOf, wordsOf, named } = drawn({})
    expect(root.children.map(nameOf)).toEqual([
      "Title",
      "Header",
      "Decision: Fund the Benelux launch",
      "Decision: Set the margin that opens Germany",
      "Decision: Choose the Benelux delivery model",
    ])
    expect(wordsOf(named(root, "Title")!)).toBe("Decisions needed")
    const header = named(root, "Header")!
    expect(header.children.map(nameOf)).toEqual(["Decision", "Options", "Decides", "Needed by"])
    expect(header.children.map((cell) => wordsOf(named(cell, "Name")!))).toEqual([
      "Decision",
      "Options",
      "Decides",
      "Needed by",
    ])
    const first = named(root, "Decision: Fund the Benelux launch")!
    expect(first.children.map(nameOf)).toEqual(["Decision", "Options", "Decides", "Needed by"])
    expect(wordsOf(named(named(first, "Decision")!, "Words")!)).toBe("Fund the Benelux launch")
    expect(wordsOf(named(named(first, "Decides")!, "Words")!)).toBe("Board")
    expect(wordsOf(named(named(first, "Needed by")!, "Words")!)).toBe("26 Feb 2027")
  })

  it("marks the one recommended option and leaves an open choice unmarked", () => {
    const { root, nameOf, wordsOf, named } = drawn({})
    const options = named(named(root, "Decision: Fund the Benelux launch")!, "Options")!
    expect(options.children.map(nameOf)).toEqual([
      "Recommendation",
      "Option: $9M for 25 stores",
      "Option: No launch before 2028",
    ])
    const recommendation = named(options, "Recommendation")!
    const mark = named(recommendation, "Recommended")!
    const first = named(recommendation, "Option: $14M for 40 stores")!
    expect([first, ...options.children.slice(1)].map(wordsOf)).toEqual([
      "$14M for 40 stores",
      "$9M for 25 stores",
      "No launch before 2028",
    ])
    expect(mark.box.y).toBeCloseTo(first.box.y, -1)
    expect(first.box.x + first.box.w).toBeLessThanOrEqual(mark.box.x)
    const open = drawn({ decisions: [decision({ options: "$14M for 40 stores\n$9M for 25 stores" })] })
    expect(open.flat(open.root).map(open.nameOf)).not.toContain("Recommended")
    const stacked = open.named(open.named(open.root, "Decision: Fund the launch")!, "Options")!
    expect(stacked.children.map(open.nameOf)).toEqual(["Option: $14M for 40 stores", "Option: $9M for 25 stores"])
    expect(stacked.children[0]!.box.x).toBe(stacked.children[1]!.box.x)
  })

  it("sets the options inside their column as the other cells are, starting on the decision's first line", () => {
    for (const { id } of styles) {
      const { root, nameOf, named } = drawn({}, id)
      const header = named(root, "Header")!
      const optionsHead = named(header, "Options")!
      const headWords = named(optionsHead, "Name")!
      for (const name of [
        "Decision: Fund the Benelux launch",
        "Decision: Set the margin that opens Germany",
        "Decision: Choose the Benelux delivery model",
      ]) {
        const row = named(root, name)!
        const statement = named(row, "Decision")!
        const options = named(row, "Options")!
        for (const entry of options.children) {
          const offset = nameOf(entry) === "Recommendation" ? entry.children[0]!.box.x : 0
          expect(options.box.x + entry.box.x + offset, `${id} ${name}`).toBeCloseTo(
            optionsHead.box.x + headWords.box.x,
            0,
          )
        }
        const first = options.children[0]!
        expect(options.box.y + first.box.y, `${id} ${name}`).toBeCloseTo(
          statement.box.y + named(statement, "Words")!.box.y,
          0,
        )
        const last = options.children.at(-1)!
        expect(options.box.y + last.box.y + last.box.h, `${id} ${name}`).toBeLessThan(row.box.h)
      }
    }
  })

  it("prints the decider and the date that are still open instead of leaving them blank", () => {
    const { root, named, wordsOf } = drawn({ decisions: [decision({ decides: "", date: "" })] })
    const row = named(root, "Decision: Fund the launch")!
    expect(wordsOf(named(named(row, "Decides")!, "Words")!)).toBe("Decision maker to be confirmed")
    expect(wordsOf(named(named(row, "Needed by")!, "Words")!)).toBe("Date to be agreed")
  })

  it("refuses one option, five options, two recommendations and an eighth decision", () => {
    expect(refusal({ decisions: [decision({ options: "+ $14M for 40 stores" })] }).message).toContain("at least 2")
    expect(refusal({ decisions: [decision({ options: "+ a\nb\nc\nd\ne" })] }).message).toContain("at most 4 options")
    expect(refusal({ decisions: [decision({ options: "+ a\n+ b" })] }).message).toContain("recommend one option")
    const over = refusal({ decisions: many(8) })
    expect(over.field).toBe("decisions")
    expect(over.message).toContain("at most 7 decisions")
    expect(over.message).toContain("backup slide")
  })

  it("refuses more decisions than a slide's body holds, with the room they need", () => {
    const tall = refusal({ decisions: many(7).map((each) => decision({ ...each, options: "+ a\nb\nc\nd" })) })
    expect(tall.field).toBe("box")
    expect(tall.message).toMatch(/needs [0-9]+ px of height and a slide's body holds 680 px/)
    expect(tall.message).toContain("backup slide")
  })

  it("measures its decisions and a decision column of 17 to 21.4% in every style and format", () => {
    for (const { theme, id } of styles)
      for (const format of formats) {
        const layers = layersOf("decisions-needed", theme, format)
        const count = measures["decisions-needed"]!["decisions-count"]!(layers, format.size)
        const [share] = measures["decisions-needed"]!["decisions-column-share"]!(layers, format.size)
        expect(count, `${id} ${format.name}`).toEqual([3])
        expect(share, `${id} ${format.name}`).toBeGreaterThanOrEqual(17)
        expect(share, `${id} ${format.name}`).toBeLessThanOrEqual(21.4)
      }
  })
})
