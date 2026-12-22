import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const [wide] = formats

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, { theme, size, room }: { theme: doom.Theme; size: doom.Props["size"]; room?: object }) {
  const tree = block("recommendation", props, { theme, size, ...(room === undefined ? {} : { room }) })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const layers = new Map<string, { box: Box; size?: number; stored: doom.Node }>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const size = node.text?.lines.flatMap((line) => line.runs).find((run) => run.text.trim() !== "")?.size
      layers.set(doom.propOf(stored, "name") ?? "", { box, ...(size === undefined ? {} : { size }), stored })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    tree,
    layer: (name: string) => layers.get(name)!,
    names: [...layers.keys()],
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const refusal = (props: object) => {
  const { theme } = styles[0]!
  try {
    block("recommendation", props, { theme, size: wide!.size })
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`drew ${JSON.stringify(props)}`)
}

describe("recommendation", () => {
  for (const { id, theme } of styles)
    it(`sets the statement and its reasons at one size, the statement bold in the only box, in ${id}`, () => {
      const drawing = drawn({}, { theme, size: wide!.size })
      const statement = drawing.layer("Statement")
      const reasons = drawing.names.filter((name) => name.startsWith("Reason: ")).map(drawing.layer)
      expect(reasons).toHaveLength(3)
      for (const reason of reasons) expect(statement.size).toBe(reason.size)
      expect(doom.propOf(statement.stored, "text")!.spans.every(({ bold }) => bold === true)).toBe(true)
      const boxed = drawing.names.filter(
        (name) => (doom.propOf(drawing.layer(name).stored, "strokes") ?? []).length > 0,
      )
      expect(boxed).toEqual(["Box"])
      const box = drawing.layer("Box").box
      expect(statement.box.x).toBeGreaterThan(box.x)
      expect(statement.box.y + statement.box.h).toBeLessThan(box.y + box.h)
      expect(drawing.problems()).toEqual([])
    })

  for (const { name: format, size } of formats)
    it(`puts the reasons beside the box at its default size, level with its title, in ${format}`, () => {
      const { theme } = styles.find(({ id }) => id === "consulting")!
      const drawing = drawn({}, { theme, size })
      const box = drawing.layer("Box").box
      const heading = drawing.layer("Heading").box
      const title = drawing.layer("Box title")
      expect(heading.x).toBeGreaterThan(box.x + box.w)
      expect(heading.y).toBeCloseTo(title.box.y + Number(doom.propOf(title.stored, "text")!.padding?.t))
    })

  it("draws the reasons beneath the box when placed narrower than the side-by-side layout needs", () => {
    const { theme } = styles[0]!
    const narrow = drawn({}, { theme, size: wide!.size, room: { w: 1200 } })
    expect(narrow.tree.props).toMatchObject({ origin: { form: "beneath" } })
    const box = narrow.layer("Box").box
    expect(narrow.layer("Heading").box.y).toBeGreaterThan(box.y + box.h)
  })

  it("adds a status inside the box, never outside it", () => {
    const { theme } = styles[0]!
    const drawing = drawn({ status: "Decision needed by 14 March" }, { theme, size: wide!.size })
    const box = drawing.layer("Box").box
    const status = drawing.layer("Status").box
    expect(status.y).toBeGreaterThan(drawing.layer("Statement").box.y)
    expect(status.y + status.h).toBeLessThan(box.y + box.h)
    expect(drawing.problems()).toEqual([])
  })

  it.each([
    ["no reasons", { reasons: [] }, /statement block/],
    ["an empty statement", { statement: " " }, /say what to do/],
  ])("refuses %s with advice, naming the property", (_, props, advice) => {
    const error = refusal(props)
    expect(error.message).toMatch(advice)
    expect(error.field).toBe(Object.keys(props)[0])
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("recommendation", {}).notes).toEqual([])
  })

  it.each([
    [
      "a sixth reason",
      { reasons: ["A b c", "D e f", "G h i", "J k l", "M n o", "P q r"] },
      [noted("reasons", "block-count", "6 reasons")],
    ],
    [
      "a reason over twenty words",
      { reasons: ["word ".repeat(21).trim(), "Short reason"] },
      [noted("reasons.0", "block-words", "21 words")],
    ],
    [
      "a statement over twenty words",
      {
        statement:
          "Move every one of our regional warehouses into a single new hub in the Midlands so that we cut costs and keep delivery fast",
      },
      [noted("statement", "block-words", "24 words")],
    ],
    [
      "two recommendations on two lines",
      { statement: "Close the Leeds plant\nOpen a hub in Hull" },
      [noted("statement", "block-form", "more than one recommendation")],
    ],
    [
      "two recommendations in two sentences",
      { statement: "Close the Leeds plant. Open a hub in Hull." },
      [noted("statement", "block-form", "more than one recommendation")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("recommendation", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
