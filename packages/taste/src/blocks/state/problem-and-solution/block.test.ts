import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, theme: doom.Theme, size: doom.Props["size"]) {
  const tree = block("problem-and-solution", props, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const layers = new Map<string, { box: Box; stored: doom.Node }>()
  const boxes = new Map<string, Box>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(stored, "name") ?? ""
      boxes.set(node.id, box)
      if (!layers.has(name)) layers.set(name, { box, stored })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => layers.get(name)!.box,
    stored: (name: string) => layers.get(name)!.stored,
    names: [...layers.keys()],
    pointBox: (name: string) => boxes.get(doom.childrenOf(grown.doom, layers.get(name)!.stored.id)[0]!.id)!,
    point: (name: string) => doom.propOf(doom.childrenOf(grown.doom, layers.get(name)!.stored.id)[0], "text")!,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const refusal = (props: object) => {
  const { theme } = styles[0]!
  try {
    block("problem-and-solution", props, { theme, size: formats[0]!.size })
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`drew ${JSON.stringify(props)}`)
}

const accented = (stored: doom.Node) =>
  JSON.stringify([doom.propOf(stored, "fills"), doom.propOf(stored, "strokes")]).includes('"accent1"')

const defaults = [
  "Callers wait 14 minutes at peak hours",
  "31% of calls repeat a question on a bill",
  "Agents re-key every case into three systems",
] as const

describe("problem and solution", () => {
  for (const { name: format, size } of formats)
    for (const { id, theme } of styles)
      it(`sets each problem level with its solution, left against right, in ${id} / ${format}`, () => {
        const drawing = drawn({}, theme, size)
        for (const row of defaults) {
          const problem = drawing.box(`Problem: ${row}`)
          const solution = drawing.box(`Solution: ${row}`)
          expect(solution.y).toBeCloseTo(problem.y)
          expect(solution.h).toBeCloseTo(problem.h)
          expect(solution.x).toBeGreaterThan(problem.x + problem.w)
          expect(solution.w).toBeCloseTo(problem.w)
        }
        expect(drawing.box("Problem heading").x).toBeCloseTo(drawing.box(`Problem: ${defaults[0]}`).x)
        expect(drawing.box("Solution heading").x).toBeCloseTo(drawing.box(`Solution: ${defaults[0]}`).x)
        expect(drawing.problems()).toEqual([])
      })

  it("carries the accent on the solution side only", () => {
    const { theme } = styles[0]!
    const drawing = drawn({}, theme, formats[0]!.size)
    const lit = drawing.names.filter((name) => accented(drawing.stored(name)))
    expect(lit.length).toBeGreaterThan(0)
    for (const name of lit) expect(name).toMatch(/^Solution/)
  })

  it("joins each pair with an arrow across a wider gutter, and drops it for findings against recommendations", () => {
    const { theme } = styles[0]!
    const { size } = formats[0]!
    const arrows = drawn({}, theme, size)
    const plain = drawn({ connector: "none" }, theme, size)
    const gutter = (drawing: ReturnType<typeof drawn>) =>
      drawing.box(`Solution: ${defaults[0]}`).x -
      (drawing.box(`Problem: ${defaults[0]}`).x + drawing.box(`Problem: ${defaults[0]}`).w)
    expect(arrows.names.filter((name) => name.startsWith("Arrow: "))).toHaveLength(3)
    expect(plain.names.filter((name) => name.startsWith("Arrow: "))).toEqual([])
    expect(gutter(arrows)).toBeGreaterThan(gutter(plain))
    expect(plain.problems()).toEqual([])
  })

  it("lists two or three actions as points inside their problem's row, first lines on one baseline", () => {
    const { theme } = styles[0]!
    const drawing = drawn(
      {
        pairs: [
          {
            problem: "Orders ship 3 days late in one in five weeks",
            solution: "Add a second shift\nBook carriers a week ahead",
          },
          { problem: "Returns take 21 days to refund", solution: "Refund on scan at the depot" },
          { problem: "Stock counts drift by 4% a month", solution: "Count one aisle a day" },
        ],
      },
      theme,
      formats[0]!.size,
    )
    const [late, refunds] = ["Orders ship 3 days late in one in five weeks", "Returns take 21 days to refund"]
    expect(drawing.point(`Solution: ${late}`).paras.map(({ list }) => list)).toEqual(["bullet", "bullet"])
    expect(drawing.point(`Solution: ${refunds}`).paras.map(({ list }) => list)).toEqual([undefined])
    expect(drawing.box(`Solution: ${late}`).y).toBeCloseTo(drawing.box(`Problem: ${late}`).y)
    expect(drawing.box(`Solution: ${late}`).h).toBeCloseTo(drawing.box(`Problem: ${late}`).h)
    expect(drawing.pointBox(`Solution: ${late}`).y).toBeCloseTo(drawing.pointBox(`Problem: ${late}`).y)
    expect(drawing.problems()).toEqual([])
  })

  it.each([
    ["no pairs", { pairs: [] }, /at least one problem/],
    [
      "a sixth pair, only for its height",
      { pairs: Array.from({ length: 6 }, (_, at) => ({ problem: `P${String(at)}`, solution: `S${String(at)}` })) },
      /needs \d+ px of height/,
    ],
    [
      "a problem without its solution",
      { pairs: [{ problem: "Late orders", solution: " " }] },
      /both its problem and the solution/,
    ],
  ])("refuses %s with advice", (_, props, advice) => {
    const error = refusal(props)
    expect(error.message).toMatch(advice)
    expect(error.field).toBe(props.pairs.length > 5 ? "box" : "pairs")
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("problem-and-solution", {}).notes).toEqual([])
  })

  it.each([
    [
      "two problems in one row",
      { pairs: [{ problem: "Late\nLost", solution: "Track" }] },
      [noted("pairs.0.problem", "block-form", "2 problems")],
    ],
    [
      "a fourth action",
      { pairs: [{ problem: "Late", solution: "a\nb\nc\nd" }] },
      [noted("pairs.0.solution", "block-count", "4 actions")],
    ],
    [
      "more than seven actions",
      { pairs: [{ problem: "A", solution: "a\nb\nc\nd\ne\nf\ng\nh" }] },
      [noted("pairs.0.solution", "block-count", "8 actions"), noted("pairs", "block-count", "8 actions in all")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("problem-and-solution", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
