import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("framework", props, { theme, size })] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name)!,
    words: (name: string) => doom.propOf(nodes.get(name), "text")?.chars,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const pillars = {
  model: "Digital strategy: three pillars and their enablers",
  elements: [
    { name: "Digital producer", findings: "Two software exporters of scale" },
    { name: "Digital economy", findings: "" },
    { name: "Digital government", findings: "Tax filing online since 2024" },
  ],
  enabler: [{ name: "Enablers", findings: "Fibre reaches 61% of homes" }],
}

describe("framework", () => {
  it("names the model and gives each element one equal box in the model's order", () => {
    const frame = drawn(pillars)
    expect(frame.words("Model")).toBe("Digital strategy: three pillars and their enablers")
    const boxes = pillars.elements.map(({ name }) => frame.box(`Element: ${name}`))
    expect(boxes.map(({ x }) => x)).toEqual(boxes.map(({ x }) => x).toSorted((one, two) => one - two))
    expect(new Set(boxes.map(({ w }) => w)).size).toBe(1)
    expect(frame.words("Findings: Digital economy")).toBeUndefined()
    expect(frame.box("Element: Digital economy").w).toBe(boxes[0]!.w)
    expect(frame.problems()).toEqual([])
  })

  it("draws an element that spans the others as one band under them", () => {
    const frame = drawn(pillars)
    const band = frame.box("Element: Enablers band")
    expect(band.w).toBeGreaterThan(frame.box("Element: Digital producer").w * 2)
    expect(band.y).toBeGreaterThan(frame.box("Element: Digital producer").y)
  })

  it("sets four elements two by two and draws its default without a problem", () => {
    const four = drawn({
      ...pillars,
      elements: [...pillars.elements, { name: "Digital skills", findings: "" }],
      enabler: [],
    })
    expect(four.box("Element: Digital economy").y).toBe(four.box("Element: Digital producer").y)
    expect(four.box("Element: Digital government").y).toBeGreaterThan(four.box("Element: Digital producer").y)
    expect(drawn({}).problems()).toEqual([])
  })

  const refused = (props: object) => () => block("framework", props, { theme, size })

  it.each([["an element named twice", { elements: [...pillars.elements, pillars.elements[0]] }, /appears twice/]])(
    "refuses %s, naming the fix",
    (_, props, note) => {
      expect(refused({ ...pillars, ...props })).toThrow(note)
    },
  )
})

it.each([
  [
    "two elements",
    { elements: Array.from({ length: 2 }, (_, at) => ({ name: `Item ${String(at + 1)}`, findings: "One finding" })) },
    { field: "elements", code: "block-count", note: /compare two side by side/ },
  ],
  [
    "ten elements",
    {
      elements: Array.from({ length: 10 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        findings: "One finding\nAnother one",
      })),
    },
    { field: "elements", code: "block-count", note: /10 elements are more than the 9 .* two slides/ },
  ],
  [
    "five findings",
    { elements: Array.from({ length: 3 }, (_, at) => ({ name: `Item ${String(at + 1)}`, findings: "A\nB\nC\nD\nE" })) },
    { field: "elements", code: "block-count", note: /5 findings in "Item 1" are more than the 4/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("framework", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("framework", {}).notes).toEqual([])
  expect(
    notedDraw("framework", {
      elements: Array.from({ length: 9 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        findings: "A\nB\nC\nD\nE\nF",
      })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
