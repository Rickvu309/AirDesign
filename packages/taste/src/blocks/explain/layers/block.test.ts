import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { minimum } = blocks().find(({ name }) => name === "layers")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("layers", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const boxes = new Map<string, Box>()
  const texts = new Map<string, { readonly chars: string; readonly size: number }>()
  const walk = (resolved: readonly doom.Resolved[], from: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      const name = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? ""
      boxes.set(name, own)
      const size = node.text?.lines[0]?.runs[0]?.size
      const chars = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "text")?.chars
      if (size !== undefined && chars !== undefined) texts.set(name, { chars, size })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    text: (name: string) => texts.get(name),
    problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`layers drew ${JSON.stringify(props)}`)
}

const levels = [
  { band: "Channels", part: "Mobile app" },
  { band: "Products", part: "Payments" },
  { band: "Data", part: "Customer record" },
  { band: "Infrastructure", part: "Cloud hosting" },
] as const

const stack = [
  { name: "Apps", parts: "Web\nMobile", gives: "" },
  { name: "Services", parts: "Orders\nBilling", gives: "One API for every app" },
  { name: "Platform", parts: "Cloud\nIdentity", gives: "Runs the services" },
]

describe("the layers block", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, minimum.w).problems).toEqual([])
      })

  it("stacks one full-width band per level in the order given, the last at the bottom, each name level with its parts and larger than the words inside", () => {
    const layers = drawn({})
    const bands = levels.map(({ band }) => layers.box(`Band: ${band}`)!)
    for (const [at, band] of bands.entries()) {
      expect(band.x).toBe(bands[0]!.x)
      expect(band.w).toBe(bands[0]!.w)
      if (at > 0) expect(band.y).toBeGreaterThan(bands[at - 1]!.y + bands[at - 1]!.h)
    }
    expect(layers.text("Band name: Infrastructure")!.chars).toBe("Infrastructure")
    for (const { band, part: first } of levels) {
      const name = layers.box(`Band name: ${band}`)!
      const part = layers.box(`Part: ${first}`)!
      expect(name.x + name.w).toBeLessThan(part.x)
      expect(layers.text(`Band name: ${band}`)!.size).toBeGreaterThan(layers.text(`Part: ${first}`)!.size)
    }
    const middle = ({ y, h }: Box) => y + h / 2
    for (const { band, part: first } of levels) {
      const name = layers.box(`Band name: ${band}`)!
      const part = layers.box(`Part: ${first}`)!
      expect(middle(name)).toBeCloseTo(middle(part), 0)
      const gives = layers.box(`Gives: ${band}`)!
      expect(layers.text(`Gives: ${band}`)!.size).toBeLessThan(layers.text(`Band name: ${band}`)!.size)
      expect(gives.x).toBe(part.x)
      expect(gives.y).toBeGreaterThan(part.y + part.h)
    }
  })

  it("keeps a band with no parts and says it is empty", () => {
    const layers = drawn({ bands: stack.map((band, at) => (at === 1 ? { ...band, parts: "" } : band)) })
    expect(layers.problems).toEqual([])
    expect(layers.text("Parts: Services")!.chars).toBe("Nothing at this level yet")
  })

  it("brackets neighbouring bands beside the stack and names the group", () => {
    const layers = drawn({
      bands: stack,
      groups: [{ name: "Run by the platform team", from: "Services", to: "Platform" }],
    })
    expect(layers.problems).toEqual([])
    const bracket = layers.box("Bracket: Run by the platform team")!
    const upper = layers.box("Band: Services")!
    const lower = layers.box("Band: Platform")!
    expect(bracket.x).toBeGreaterThan(upper.x + upper.w)
    expect(bracket.y).toBeCloseTo(upper.y, 0)
    expect(bracket.y + bracket.h).toBeCloseTo(lower.y + lower.h, 0)
    expect(layers.box("Group name: Run by the platform team")!.x).toBeGreaterThan(bracket.x + bracket.w)
  })

  it("refuses a band named twice and groups that miss, reverse or share bands", () => {
    expect(refusal({ bands: stack.map((band) => ({ ...band, name: "Apps" })) })).toMatchObject({
      field: "bands",
      message: expect.stringContaining("one band per level"),
    })
    const group = (from: string, to: string) => ({ name: "Group", from, to })
    expect(refusal({ bands: stack, groups: [group("Apps", "Data")] })).toMatchObject({ field: "groups" })
    expect(refusal({ bands: stack, groups: [group("Platform", "Apps")] })).toMatchObject({
      field: "groups",
      message: expect.stringContaining("upper band first"),
    })
    expect(
      refusal({ bands: stack, groups: [group("Apps", "Services"), { ...group("Services", "Platform"), name: "Two" }] }),
    ).toMatchObject({ field: "groups", message: expect.stringContaining("two groups") })
    expect(refusal({ bands: stack.slice(0, 1) })).toMatchObject({ field: "bands" })
  })
})

it.each([
  [
    "a sixth band",
    { bands: Array.from({ length: 6 }, (_, at) => ({ name: `Item ${String(at + 1)}`, parts: "One\nTwo", gives: "" })) },
    { field: "bands", code: "block-count", note: /6 bands are more than the 5/ },
  ],
  [
    "nine parts in a band",
    {
      bands: Array.from({ length: 3 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        parts: "A\nB\nC\nD\nE\nF\nG\nH\nI",
        gives: "",
      })),
    },
    { field: "bands", code: "block-count", note: /9 parts in "Item 1" are more than the 5/ },
  ],
  [
    "a fourth group",
    {
      bands: Array.from({ length: 4 }, (_, at) => ({ name: `Item ${String(at + 1)}`, parts: "One\nTwo", gives: "" })),
      groups: Array.from({ length: 4 }, (_, at) => ({
        name: `Team ${String(at)}`,
        from: `Item ${String(at + 1)}`,
        to: `Item ${String(at + 1)}`,
      })),
    },
    { field: "groups", code: "block-count", note: /4 groups are more than the 3/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("layers", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("layers", {}).notes).toEqual([])
  expect(
    notedDraw("layers", {
      bands: Array.from({ length: 12 }, (_, at) => ({ name: `Item ${String(at + 1)}`, parts: "One\nTwo", gives: "" })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
