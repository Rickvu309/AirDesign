import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const { size } = formats[0]!
const themeOf = (id: string) => styles.find((style) => style.id === id)!.theme

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function growAsk(props: object, look = "neutral", { size } = formats[0]!) {
  const theme = themeOf(look)
  return doom.doomFromTree({ theme, size, slides: [{ children: [block("the-ask", props, { theme, size })] }] })
}

function askProblems({ doom: deck, slides }: doom.Grown) {
  return doom.layoutProblems(deck, slides, estimate, problemRules)
}

function drawn(props: object, look?: string) {
  const grown = growAsk(props, look)
  const boxes = new Map<string, Box>()
  const sizes = new Map<string, number>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }, path: string) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const name = `${path}${doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? ""}`
      boxes.set(name, box)
      const run = node.text?.lines.flatMap((line) => line.runs).find((each) => each.text.trim() !== "")
      if (run !== undefined) sizes.set(name, run.size)
      walk(node.children, box, `${name}/`)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 }, "")
  return {
    has: (name: string) => boxes.has(name),
    box: (name: string) => boxes.get(name)!,
    size: (name: string) => sizes.get(name),
    uses: [...boxes].filter(([name]) => /^The ask\/Uses\/Use: [^/]+$/.test(name)).map(([, box]) => box),
    tags: [...boxes.keys()].filter((name) => name.endsWith("/Amount")),
    problems: () => askProblems(grown),
  }
}

const figure = "The ask/Headline/Figure"
const ask = "The ask/Headline/Ask"
const uses = [
  { amount: "$8.4M", use: "Fit out 40 stores" },
  { amount: "$3.6M", use: "Stock and staff" },
  { amount: "$2.0M", use: "Marketing" },
]

describe("the ask", () => {
  it.each(styles)("sets the figure largest, the ask under it, and each use smaller still beneath in $id", ({ id }) => {
    const drawing = drawn({}, id)
    expect(drawing.size(figure)!).toBeGreaterThan(drawing.size(ask)!)
    expect(drawing.size(ask)!).toBeGreaterThan(
      drawing.size("The ask/Uses/Use: Fit out 40 stores at $210K each/Pays for")!,
    )
    expect(drawing.box(ask).y).toBeGreaterThan(drawing.box(figure).y)
    expect(drawing.box("The ask/Uses").y).toBeGreaterThan(drawing.box(ask).y + drawing.box(ask).h)
    expect(drawing.problems()).toEqual([])
  })

  it.each([2, 3])("draws %i uses in equal columns, each with its amount", (count) => {
    const drawing = drawn({ uses: uses.slice(0, count) })
    expect(drawing.uses).toHaveLength(count)
    expect(new Set(drawing.uses.map(({ w }) => w)).size).toBe(1)
    expect(drawing.tags).toHaveLength(count)
    expect(drawing.problems()).toEqual([])
  })

  it("sets a decision ask with no figure at the figure's place and size step", () => {
    const decision = drawn({
      figure: "",
      ask: "Approve the 12 store leases in Antwerp, Ghent and Rotterdam before 15 January",
      uses: [
        { amount: "", use: "Leases signed by the end of January" },
        { amount: "", use: "First three stores open in May" },
      ],
    })
    const funding = drawn({})
    expect(decision.has(figure)).toBe(false)
    expect(decision.box(ask).y).toBe(funding.box(figure).y)
    expect(decision.size(ask)).toBeGreaterThan(funding.size(ask)!)
    expect(decision.size(ask)! / funding.size(figure)!).toBeGreaterThan(0.85)
    expect(decision.tags).toEqual([])
    expect(decision.problems()).toEqual([])
  })

  it("keeps a placeholder figure's slot at the figure's size, so the ask does not move", () => {
    const known = drawn({})
    const unknown = drawn({ figure: "$XM" })
    expect(unknown.size(figure)).toBe(known.size(figure))
    expect(unknown.box(ask).y).toBe(known.box(ask).y)
  })

  it("draws the ask alone when the one use is already in its sentence", () => {
    const drawing = drawn({ ask: "to fund 18 months of growth and reach $13M in annual revenue", uses: [] })
    expect(drawing.has("The ask/Uses")).toBe(false)
    expect(drawing.problems()).toEqual([])
  })

  it.each(styles.flatMap(({ id }) => formats.map((format) => ({ id, format }))))(
    "never leaves the ask's last word alone or breaks a word in $id on $format.name",
    ({ id, format }) => {
      const words = "to open 40 stores in Belgium, the Netherlands and Luxembourg over the next 18 months".split(" ")
      const asks = words.slice(3).map((_, at) => words.slice(0, at + 4).join(" "))
      for (const decision of [false, true])
        for (const each of asks) {
          const grown = growAsk({ ask: each, ...(decision ? { figure: "" } : {}) }, id, format)
          expect(askProblems(grown), `${decision ? "decision" : "funding"}: ${each}`).toEqual([])
        }
    },
  )

  const refused = (props: object) => () => block("the-ask", props, { theme: themeOf("neutral"), size })

  it.each([
    ["a use that says nothing", { uses: [uses[0], { ...uses[1], use: "" }, uses[2]] }, /what use 2 pays for/],
    ["an empty ask", { ask: " " }, /say in one sentence/],
  ])("refuses %s, naming the property and what to do", (_, props, message) => {
    expect(refused(props)).toThrow(message)
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("the-ask", {}).notes).toEqual([])
  })

  it.each([
    [
      "a fourth use",
      { uses: [...uses, { amount: "$1.0M", use: "A reserve" }] },
      [noted("uses", "block-count", "4 uses")],
    ],
    [
      "six uses",
      { uses: Array.from({ length: 6 }, (_, at) => ({ amount: "$1.0M", use: `Open region ${String(at)}` })) },
      [noted("uses", "block-count", "6 uses")],
    ],
    ["a single use", { uses: uses.slice(0, 1) }, [noted("uses", "block-count", "one use")]],
    [
      "an amount for some uses only",
      { uses: [uses[0], { ...uses[1], amount: "" }, uses[2]] },
      [noted("uses", "block-form", "every use its amount")],
    ],
    [
      "a valuation",
      { ask: "to open 40 stores at a $60M pre-money valuation" },
      [noted("ask", "block-form", "deal terms")],
    ],
    [
      "deal terms in a use",
      { uses: [uses[0], uses[1], { amount: "$2.0M", use: "Term sheet by March" }] },
      [noted("ask", "block-form", "deal terms")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("the-ask", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
