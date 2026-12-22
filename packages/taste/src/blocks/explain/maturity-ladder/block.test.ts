import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { minimum } = blocks().find(({ name }) => name === "maturity-ladder")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "consulting", format = formats[0]!, room: { w?: number; h?: number } = {}) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("maturity-ladder", props, { theme, size: format.size, room })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, ...room } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const boxes = new Map<string, Box>()
  const words = new Map<string, string>()
  const walk = (resolved: readonly doom.Resolved[], from: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(stored, "name") ?? ""
      boxes.set(name, own)
      const chars = doom.propOf(stored, "text")?.chars
      if (chars !== undefined) words.set(name, chars)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    words: (name: string) => words.get(name),
    names: () => [...boxes.keys()],
    problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`maturity ladder drew ${JSON.stringify(props)}`)
}

const names = ["Ad hoc", "Repeatable", "Defined", "Automated"]
const level = (name: string, next = "") => ({ name, description: `True at ${name}`, next })

describe("the maturity ladder", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own size and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, minimum).problems).toEqual([])
      })

  it("rises as a staircase of equal steps, each one step right of and one rise above the level below", () => {
    const ladder = drawn({})
    const steps = names.map((name) => ladder.box(`Step: ${name}`)!)
    for (const { w, h } of steps) {
      expect(w).toBeCloseTo(steps[0]!.w, 0)
      expect(h).toBeCloseTo(steps[0]!.h, 0)
    }
    const rises = steps.slice(1).map(({ y }, at) => steps[at]!.y - y)
    for (const rise of rises) expect(rise).toBeGreaterThan(0)
    for (const rise of rises) expect(rise).toBeCloseTo(rises[0]!, 0)
    for (const [at, { x }] of steps.slice(1).entries()) expect(x).toBeGreaterThan(steps[at]!.x + steps[at]!.w)
  })

  it("numbers and names every level in order, lowest first, with what is true there", () => {
    const ladder = drawn({})
    expect(names.map((name) => ladder.words(`Number: ${name}`))).toEqual(["1", "2", "3", "4"])
    expect(names.map((name) => ladder.words(`Name: ${name}`))).toEqual(names)
    expect(ladder.words("Description: Ad hoc")).toBe("Each team keeps its own spreadsheets")
    for (const name of names) {
      const step = ladder.box(`Step: ${name}`)!
      const said = ladder.box(`Description: ${name}`)!
      expect(said.y).toBeGreaterThan(step.y)
      expect(said.y + said.h).toBeLessThan(step.y + step.h)
    }
  })

  it("says what it takes to move up above each step but the top, beside the next step", () => {
    const ladder = drawn({})
    expect(ladder.words("Next: Ad hoc")).toBe("To move up: name an owner for each data set")
    expect(ladder.box("Next: Automated")).toBeUndefined()
    for (const [at, name] of names.slice(0, -1).entries()) {
      const next = ladder.box(`Next: ${name}`)!
      const step = ladder.box(`Step: ${name}`)!
      const above = ladder.box(`Step: ${names[at + 1]!}`)!
      expect(next.y + next.h).toBeLessThanOrEqual(step.y)
      expect(next.x + next.w).toBeLessThan(above.x)
      expect(next.y + next.h).toBeGreaterThan(above.y)
    }
  })

  it("marks the current and target levels in words, and rings the current level", () => {
    const ladder = drawn({})
    expect(ladder.words("Standing: Repeatable")).toBe("Current")
    expect(ladder.words("Standing: Defined")).toBe("Target")
    expect(ladder.words("Standing: Ad hoc")).toBeUndefined()
    expect(ladder.box("Focus: Repeatable")).toEqual(ladder.box("Step: Repeatable"))
    expect(ladder.box("Focus: Defined")).toBeUndefined()
    const bare = drawn({ current: "", target: "" })
    expect(names.map((name) => bare.words(`Standing: ${name}`))).toEqual([undefined, undefined, undefined, undefined])
  })

  it("keeps a level not yet described with its name and no stand-in", () => {
    const ladder = drawn({
      levels: [
        level("Initial", "write the process down"),
        { name: "Repeatable", description: "", next: "" },
        level("Defined"),
      ].map((each, at, all) => (at === all.length - 1 ? { ...each, next: "" } : each)),
      current: "Initial",
      target: "",
    })
    expect(ladder.words("Description: Repeatable")).toBeUndefined()
    expect(ladder.words("Next: Repeatable")).toBeUndefined()
  })

  it("refuses a next above the top level and a target that is not above the current level", () => {
    const top = refusal({ levels: [level("A", "x"), level("B", "y"), level("C", "z")], current: "", target: "" })
    expect(top.message).toContain(`"C" is the top level`)
    expect(refusal({ current: "Expert" }).field).toBe("current")
    const below = refusal({ current: "Defined", target: "Repeatable" })
    expect(below.field).toBe("target")
  })
})

it.each([
  [
    "two levels",
    {
      current: "",
      target: "",
      levels: Array.from({ length: 2 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        description: "True here",
        next: "",
      })),
    },
    { field: "levels", code: "block-count", note: /before-and-after/ },
  ],
  [
    "a seventh level",
    {
      current: "",
      target: "",
      levels: Array.from({ length: 7 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        description: "True here",
        next: "",
      })),
    },
    { field: "levels", code: "block-count", note: /7 levels are more than the 6 .* table with one row per level/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("maturity-ladder", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("maturity-ladder", {}).notes).toEqual([])
  expect(
    notedDraw("maturity-ladder", {
      current: "",
      target: "",
      levels: Array.from({ length: 13 }, (_, at) => ({ name: `Item ${String(at + 1)}`, description: "", next: "" })),
    }).refused,
  ).toMatch(/12 is the most/)
  expect(
    notedDraw("maturity-ladder", {
      current: "",
      target: "",
      levels: Array.from({ length: 10 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        description: "True here",
        next: "",
      })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
