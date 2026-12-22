import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { minimum } = blocks().find(({ name }) => name === "pyramid")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "consulting", format = formats[0]!, room: { w?: number; h?: number } = {}) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("pyramid", props, { theme, size: format.size, room })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, ...room } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const boxes = new Map<string, Box>()
  const words = new Map<string, string>()
  const sizes = new Map<string, number>()
  const walk = (resolved: readonly doom.Resolved[], from: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(stored, "name") ?? ""
      boxes.set(name, own)
      const chars = doom.propOf(stored, "text")?.chars
      if (chars !== undefined) words.set(name, chars)
      const size = node.text?.lines[0]?.runs[0]?.size
      if (size !== undefined) sizes.set(name, size)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    words: (name: string) => words.get(name),
    size: (name: string) => sizes.get(name),
    problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`pyramid drew ${JSON.stringify(props)}`)
}

const names = ["Private clients", "Premier clients", "Affluent clients", "Everyday clients"]
const middle = ({ y, h }: Box) => y + h / 2

describe("the pyramid", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own size and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, minimum).problems).toEqual([])
      })

  it("narrows its tiers toward the top at a steady rate, every tier the same depth and on one centre line", () => {
    const pyramid = drawn({})
    const tiers = names.map((name) => pyramid.box(`Tier: ${name}`)!)
    const widths = tiers.map(({ w }) => w)
    const steps = widths.slice(1).map((w, at) => w - widths[at]!)
    for (const step of steps) expect(step).toBeGreaterThan(0)
    for (const step of steps) expect(step).toBeCloseTo(steps[0]!, 0)
    for (const { h } of tiers) expect(h).toBeCloseTo(tiers[0]!.h, 0)
    for (const { x, w } of tiers) expect(x + w / 2).toBeCloseTo(tiers[0]!.x + tiers[0]!.w / 2, 0)
    for (const [at, tier] of tiers.slice(1).entries()) expect(tier.y).toBeGreaterThan(tiers[at]!.y + tiers[at]!.h)
  })

  it("names every tier at one size inside its tier, with its caption beside it on the same line", () => {
    const pyramid = drawn({})
    for (const name of names) {
      const tier = pyramid.box(`Tier: ${name}`)!
      const label = pyramid.box(`Name: ${name}`)!
      expect(pyramid.words(`Name: ${name}`)).toBe(name)
      expect(label.x).toBeGreaterThanOrEqual(tier.x)
      expect(label.x + label.w).toBeLessThanOrEqual(tier.x + tier.w)
      expect(middle(label)).toBeCloseTo(middle(tier), 0)
      const caption = pyramid.box(`Caption: ${name}`)!
      expect(caption.x).toBeGreaterThan(tier.x + tier.w)
      expect(middle(caption)).toBeCloseTo(middle(tier), 0)
    }
    expect(new Set(names.map((name) => pyramid.size(`Name: ${name}`)))).toEqual(new Set([28]))
  })

  it("says what the order means beside the tiers, on an arrow that points up", () => {
    const pyramid = drawn({ order: "Effectiveness rises to the top" })
    expect(pyramid.words("Order name")).toBe("Effectiveness rises to the top")
    const axis = pyramid.box("Order axis")!
    const top = pyramid.box(`Tier: ${names[0]!}`)!
    const base = pyramid.box(`Tier: ${names.at(-1)!}`)!
    const words = pyramid.box("Order name")!
    expect(axis.x + axis.w).toBeLessThan(base.x)
    expect(axis.y).toBeLessThan(top.y)
    expect(axis.y + axis.h).toBeCloseTo(base.y + base.h, 0)
    expect(words.x).toBeGreaterThan(axis.x + axis.w)
    expect(words.y).toBeCloseTo(axis.y, 0)
    expect(words.y + words.h).toBeLessThan(top.y)
  })

  it("keeps a tier with no caption at full depth and leaves its caption slot empty", () => {
    const tiers = [
      { name: "Elimination", caption: "Remove the hazard" },
      { name: "Substitution", caption: "" },
      { name: "Engineering controls", caption: "Isolate people from the hazard" },
    ]
    const pyramid = drawn({ tiers, order: "Effectiveness rises to the top" })
    expect(pyramid.problems).toEqual([])
    expect(pyramid.box("Caption: Substitution")).toBeUndefined()
    const depths = tiers.map(({ name }) => pyramid.box(`Tier: ${name}`)!.h)
    for (const depth of depths) expect(depth).toBeCloseTo(depths[0]!, 0)
  })

  it("wraps a long name at the same size and keeps every tier the same depth", () => {
    const tiers = [
      { name: "Board and executive committee", caption: "" },
      { name: "Senior managers", caption: "" },
      { name: "Team leads", caption: "" },
      { name: "Front-line staff", caption: "" },
    ]
    const pyramid = drawn({ tiers, order: "Decision rights rise to the top" })
    expect(pyramid.problems).toEqual([])
    expect(pyramid.box("Name: Board and executive committee")!.h).toBeGreaterThan(pyramid.box("Name: Team leads")!.h)
    expect(pyramid.size("Name: Board and executive committee")).toBe(28)
    const depths = tiers.map(({ name }) => pyramid.box(`Tier: ${name}`)!.h)
    for (const depth of depths) expect(depth).toBeCloseTo(depths[0]!, 0)
  })

  it("refuses a name too long for the top tier at the minimum, asking for more height or a shorter name", () => {
    const tiers = [
      { name: "Board and executive committee", caption: "" },
      { name: "Senior managers", caption: "" },
      { name: "Team leads", caption: "" },
      { name: "Front-line staff", caption: "" },
    ]
    const tight = (() => {
      try {
        drawn({ tiers, order: "Decision rights rise to the top" }, "consulting", formats[0]!, minimum)
      } catch (error) {
        return error as Error & { field?: string }
      }
      throw new Error("pyramid drew a three-line name in a 97 px tier")
    })()
    expect(tight.field).toBe("box")
    expect(tight.message).toContain("every tier deepens by the same amount")
  })

  it("refuses a missing order and a repeated name with the card's advice", () => {
    const silent = refusal({ order: " " })
    expect(silent.field).toBe("order")
    const twice = refusal({
      tiers: [
        { name: "Gold", caption: "" },
        { name: "Silver", caption: "" },
        { name: "Gold", caption: "" },
      ],
    })
    expect(twice.message).toContain(`"Gold"`)
  })
})

it.each([
  [
    "two tiers",
    { tiers: Array.from({ length: 2 }, (_, at) => ({ name: `Item ${String(at + 1)}`, caption: "About 200" })) },
    { field: "tiers", code: "block-count", note: /a pair.* use a comparison/ },
  ],
  [
    "an eighth tier",
    { tiers: Array.from({ length: 8 }, (_, at) => ({ name: `Item ${String(at + 1)}`, caption: "About 200" })) },
    { field: "tiers", code: "block-count", note: /8 tiers are more than the 7 .* ranked list/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("pyramid", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("pyramid", {}).notes).toEqual([])
  expect(
    notedDraw("pyramid", {
      tiers: Array.from({ length: 30 }, (_, at) => ({ name: `Item ${String(at + 1)}`, caption: "About 200" })),
    }).refused,
  ).toMatch(/^(box|tiers): /)
})
