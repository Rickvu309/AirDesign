import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const definition = blocks().find(({ name }) => name === "case-card")!

type Layer = {
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly node: doom.Node
  readonly size: number | undefined
}

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("case-card", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Layer>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const size = node.text?.lines.flatMap((line) => line.runs).find((run) => run.text.trim() !== "")?.size
      layers.set(doom.propOf(stored, "name") ?? "", { box: own, node: stored, size })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const story = {
  client: "A regional bank, 1.2M customers",
  did: "Moved card disputes to one team and one queue.",
  figure: "−45%",
  result: "days to settle a dispute, first quarter against the one before",
  note: "From the bank's dispute log",
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`case-card drew ${JSON.stringify(props)}`)
}

describe("the case card", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws one case and two in ${id} / ${format.name} with no problems at their own width and their minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn({}, { theme, size: format.size, w: definition.minimum.w }).problems).toEqual([])
        expect(drawn({ cases: [story] }, { theme, size: format.size }).problems).toEqual([])
        expect(drawn({ cases: [story] }, { theme, size: format.size, w: 560 }).problems).toEqual([])
      })

  it("needs a wider box for two cases than for one", () => {
    expect(definition.minimum.w).toBe(1160)
    expect(drawn({ cases: [story] }, { w: 560 }).problems).toEqual([])
  })

  it("reads client, work, then the result, with the figure as the largest text in each case", () => {
    const { layers } = drawn({})
    for (const key of [
      "A North Sea container terminal, 2.1M boxes a year",
      "A Baltic freight port, 900 ship calls a year",
    ]) {
      const [client, did, figure, measure] = ["client", "did", "figure", "measure"].map((part) =>
        layers.get(`Case: ${key} ${part}`)!,
      )
      expect(client!.box.y).toBeLessThan(did!.box.y)
      expect(did!.box.y).toBeLessThan(figure!.box.y)
      expect(figure!.box.y).toBeLessThan(measure!.box.y)
      expect(figure!.size).toBeGreaterThan(Math.max(client!.size!, did!.size!, measure!.size!))
    }
  })

  it.each(styles)("draws two cases at one size with their figures on one line in $id", ({ theme }) => {
    const { layers } = drawn({}, { theme })
    const [one, two] = [
      "A North Sea container terminal, 2.1M boxes a year",
      "A Baltic freight port, 900 ship calls a year",
    ]
    expect(layers.get(`Case: ${one!}`)!.box.h).toBe(layers.get(`Case: ${two!}`)!.box.h)
    expect(layers.get(`Case: ${one!}`)!.box.w).toBe(layers.get(`Case: ${two!}`)!.box.w)
    expect(layers.get(`Case: ${one!} figure`)!.box.y).toBe(layers.get(`Case: ${two!} figure`)!.box.y)
  })

  it("refuses a case with no figure, a figure with no measure and a nameless client", () => {
    expect(refusal({ cases: [{ ...story, result: "" }] })).toMatch(/what case 1's figure measures/)
    const { figure: _, ...unfigured } = story
    expect(refusal({ cases: [unfigured] })).toMatch(/give case 1 its result as a figure/)
    const { client: __, ...nameless } = story
    expect(refusal({ cases: [nameless] })).toMatch(/name case 1's client/)
  })

  it("notes more than two cases, a result in words and a long account of the work, and draws them", () => {
    for (const count of [3, 4])
      expect(noted("case-card", { cases: Array.from({ length: count }, () => story) })).toEqual(
        drawnWith(["cases", "block-count", `${String(count)} cases`]),
      )
    expect(noted("case-card", { cases: [{ ...story, figure: "Much faster" }] })).toEqual(
      drawnWith(["cases.0.figure", "block-form", "no number"]),
    )
    expect(noted("case-card", { cases: [{ ...story, did: "word ".repeat(24) }] })).toEqual(
      drawnWith(["cases.0.did", "block-words", "24 words"]),
    )
  })
})
