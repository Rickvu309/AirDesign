import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const least = blocks().find(({ name }) => name === "quote-wall")!.minimum.w
const face = "c".repeat(64)

type Layer = {
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly node: doom.Node
}

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("quote-wall", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Layer>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.set(doom.propOf(stored, "name") ?? "", { box: own, node: stored })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const voices = (count: number, extra: object = {}) =>
  Array.from({ length: count }, (_, at) => ({
    words:
      at % 2 === 0
        ? "The gate costs us an hour a visit."
        : "We lose the second load of the day at the gate, most weeks.",
    role: `Driver ${String(at + 1)}`,
    ...extra,
  }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`quote-wall drew ${JSON.stringify(props)}`)
}

const chars = (layer: Layer | undefined) => doom.propOf(layer?.node, "text")?.chars

describe("the quote wall", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn({}, { theme, size: format.size, w: least }).problems).toEqual([])
      })

  it("sets four quotes two by two and six in three columns, each card in a row as tall as the fullest", () => {
    const square = drawn({ quotes: voices(4) }).layers
    expect(square.get("Quote: Driver 2")!.box.y).toBe(square.get("Quote: Driver 1")!.box.y)
    expect(square.get("Quote: Driver 3")!.box.x).toBe(square.get("Quote: Driver 1")!.box.x)
    const six = drawn({ quotes: voices(6) }).layers
    const firstRow = [1, 2, 3].map((n) => six.get(`Quote: Driver ${String(n)}`)!.box)
    expect(new Set(firstRow.map(({ y }) => y)).size).toBe(1)
    expect(new Set(firstRow.map(({ h }) => h)).size).toBe(1)
    expect(six.get("Quote: Driver 4")!.box.y).toBeGreaterThan(firstRow[0]!.y)
  })

  it("aligns the attribution and the rule ends when quotes in a row wrap differently", () => {
    const { layers, problems } = drawn({ quotes: voices(4) }, { w: least })
    expect(problems).toEqual([])
    const short = layers.get("Quote: Driver 1 quote")!
    const long = layers.get("Quote: Driver 2 quote")!
    expect(short.box.y + short.box.h).toBe(long.box.y + long.box.h)
    expect(layers.get("Quote: Driver 1 quote by")!.box.y).toBe(layers.get("Quote: Driver 2 quote by")!.box.y)
  })

  it("prints each quote in quotation marks with who said it beneath, and names the interviews", () => {
    const { layers } = drawn({ source: "Interviews with 24 truck drivers, dispatchers and gate staff" })
    expect(chars(layers.get("Quote: Dispatcher, haulage firm quote words"))).toMatch(/^“We plan three trips.*gate\.”$/)
    expect(chars(layers.get("Quote: Dispatcher, haulage firm quote by"))).toBe("Dispatcher, haulage firm")
    expect(chars(layers.get("Source"))).toBe("Source: Interviews with 24 truck drivers, dispatchers and gate staff")
    expect(drawn({}).layers.has("Source")).toBe(false)
  })

  it("puts every speaker's photo in a circle beside their words when all are given", () => {
    const { layers, problems } = drawn({
      quotes: voices(3).map((voice, at) => ({ ...voice, person: `Person ${String(at + 1)}`, picture: face })),
    })
    expect(problems).toEqual([])
    const photo = layers.get("Quote: Person 1 face")!
    expect(photo.box.w).toBe(photo.box.h)
    expect(photo.box.x).toBeLessThan(layers.get("Quote: Person 1 quote")!.box.x)
  })

  it("refuses an unattributed quote and a photo without a name", () => {
    expect(refusal({ quotes: [...voices(2), { words: "Said by nobody at all." }] })).toMatch(/name who said quote 3/)
    expect(refusal({ quotes: [...voices(2, { picture: face })].concat(voices(1)) })).toMatch(/needs the name/)
  })

  it("notes too few or too many quotes, a long quote and photos for some speakers only, and draws them", () => {
    expect(notesOf(() => drawn({}))).toEqual([])
    const wall = (props: object) => {
      let made: ReturnType<typeof drawn> | undefined
      const notes = notesOf(() => (made = drawn(props)))
      return { notes, problems: made!.problems, layers: made!.layers }
    }
    for (const count of [1, 2]) {
      const thin = wall({ quotes: voices(count) })
      expect(thin.notes).toEqual([
        { field: "quotes", code: "block-count", note: expect.stringContaining("three or more") },
      ])
      expect(thin.problems).toEqual([])
    }
    const short = (count: number) => voices(count, { words: "Too slow at the gate." })
    for (const count of [10, 12]) {
      const full = wall({ quotes: short(count) })
      expect(full.notes).toEqual([
        { field: "quotes", code: "block-count", note: expect.stringContaining(`${String(count)} quotes`) },
      ])
      expect(full.problems, String(count)).toEqual([])
      expect([...full.layers.keys()].filter((name) => name.endsWith(" quote"))).toHaveLength(count)
    }
    expect(refusal({ quotes: voices(12) })).toMatch(/needs \d+ px of height/)
    const long = wall({ quotes: [...voices(2), { words: "word ".repeat(34), role: "Driver" }] })
    expect(long.notes).toEqual([
      { field: "quotes.2.words", code: "block-words", note: expect.stringContaining("34 words") },
    ])
    expect(long.problems).toEqual([])
    const mixed = wall({
      quotes: [...voices(2), { words: "With a face.", person: "Sam Okafor", role: "Driver", picture: face }],
    })
    expect(mixed.notes).toEqual([{ field: "quotes", code: "block-form", note: expect.stringContaining("photo") }])
    expect(mixed.problems).toEqual([])
  })
})
