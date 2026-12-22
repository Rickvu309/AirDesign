import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { measures } from "../../../testing/measures/index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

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
      "Header",
      "Decision: Fund the Benelux launch",
      "Decision: Set the margin that opens Germany",
      "Decision: Choose the Benelux delivery model",
    ])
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
      "Recommended",
      "Option: $14M for 40 stores",
      "Option: $9M for 25 stores",
      "Option: No launch before 2028",
    ])
    expect(options.children.slice(1).map(wordsOf)).toEqual([
      "$14M for 40 stores",
      "$9M for 25 stores",
      "No launch before 2028",
    ])
    const mark = named(options, "Recommended")!
    const first = named(options, "Option: $14M for 40 stores")!
    expect(mark.box.y).toBeCloseTo(first.box.y, -1)
    expect(mark.box.x + mark.box.w).toBeLessThanOrEqual(first.box.x)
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
        const mark = named(options, "Recommended")!
        const first = options.children.find((child) => nameOf(child).startsWith("Option: "))!
        expect(options.box.x + mark.box.x, `${id} ${name}`).toBeCloseTo(optionsHead.box.x + headWords.box.x, 0)
        expect(options.box.y + first.box.y, `${id} ${name}`).toBeCloseTo(
          statement.box.y + named(statement, "Words")!.box.y,
          0,
        )
        const last = options.children.at(-1)!
        expect(options.box.y + last.box.y + last.box.h, `${id} ${name}`).toBeLessThan(row.box.h)
      }
    }
  })

  it("leaves an empty decider or date empty, drops the column no decision fills and refuses an unstated decision", () => {
    const open = drawn({ decisions: [decision({ date: "" }), decision({ decision: "Pick the hub", decides: "" })] })
    const header = open.named(open.root, "Header")!
    expect(header.children.map(open.nameOf)).toEqual(["Decision", "Options", "Decides", "Needed by"])
    const first = open.named(open.root, "Decision: Fund the launch")!
    expect(open.named(first, "Needed by")!.children).toEqual([])
    expect(open.wordsOf(open.named(open.named(first, "Decides")!, "Words")!)).toBe("Board")
    const bare = drawn({ decisions: [decision({ decides: "", date: "" })] })
    expect(bare.named(bare.root, "Header")!.children.map(bare.nameOf)).toEqual(["Decision", "Options"])
    const row = bare.named(bare.root, "Decision: Fund the launch")!
    expect(row.children.map(bare.nameOf)).toEqual(["Decision", "Options"])
    expect(row.children.at(-1)!.box.x + row.children.at(-1)!.box.w).toBeCloseTo(bare.root.box.w, 0)
    expect(
      bare
        .flat(bare.root)
        .map(bare.wordsOf)
        .filter((words) => /to be/u.test(words)),
    ).toEqual([])
    expect(refusal({ decisions: [decision({ decision: " " })] }).message).toContain("state decision 1")
  })

  it("notes one option, five options, two recommendations and an eighth decision, draws them, and refuses no option", () => {
    const options = (said: string) => ({ decisions: [decision({ options: said })] })
    const draws = (props: object, ...said: readonly (readonly [code: string, note: string])[]) =>
      expect(drawnNotes("decisions-needed", props)).toMatchObject({
        notes: said.map(([code, note]) => ({ field: "decisions", code, note: expect.stringContaining(note) })),
        problems: [],
      })
    draws({})
    draws(options("+ $14M for 40 stores"), ["block-count", "one option"])
    draws(options("+ a\nb\nc\nd\ne"), ["block-count", "5 options"])
    draws(options("+ a\n+ b"), ["block-form", "recommends 2 options"])
    const eight = many(8).map((each) => ({ ...each, options: "Approve" }))
    const [over, ...rest] = drawnNotes("decisions-needed", { decisions: eight }).notes
    expect(over).toMatchObject({ code: "block-count", note: expect.stringContaining("8 decisions") })
    expect(rest).toHaveLength(8)
    expect(refusal(options(" ")).message).toContain("its options")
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
