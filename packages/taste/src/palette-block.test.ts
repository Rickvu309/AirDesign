import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { paletteSample } from "./blocks/palette-art.js"
import { block, blocks, formats, problemRules, styles } from "./index.js"
import { contrastOf, inkOn } from "./swatch-ink.js"
import { inkCases } from "./testing/palette-cases-art.js"
import { sampleOf } from "./testing/samples.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const least = blocks().find(({ name }) => name === "palette")!.minimum.w

type Layer = { readonly box: doom.Box; readonly resolved: doom.Resolved }

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("palette", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Layer>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { ...node.box, x: at.x + node.box.x, y: at.y + node.box.y }
      layers.set(doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? "", { box: own, resolved: node })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const colours = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    ...paletteSample[at % paletteSample.length],
    name: `Colour ${String(at + 1)}`,
  }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`palette drew ${JSON.stringify(props)}`)
}

describe("the palette", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems, also at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("palette"), { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("palette"), { theme, size: format.size, w: least }).problems).toEqual([])
        expect(drawn({ colours: colours(8) }, { theme, size: format.size }).problems).toEqual([])
      })

  it("paints each swatch in its own colour and derives its RGB values from the hex", () => {
    const { layers } = drawn({})
    expect(JSON.stringify(layers.get("Colour: Harbour navy swatch")!.resolved.fills)).toContain(
      paletteSample[0].hex.toLowerCase(),
    )
    expect(JSON.stringify(layers.get("Colour: Harbour navy rgb")!.resolved.text)).toContain("11 37 69")
  })

  it("gives every swatch one size, and keeps columns equal when a second row is shorter", () => {
    const { layers } = drawn({ colours: colours(7) })
    const sizes = new Set(
      Array.from({ length: 7 }, (_, at) => {
        const { w, h } = layers.get(`Colour: Colour ${String(at + 1)} swatch`)!.box
        return `${String(Math.round(w))}x${String(Math.round(h))}`
      }),
    )
    expect(sizes.size).toBe(1)
  })

  it("sets swatch words in ink that passes 4.5:1, from black to white", () => {
    for (const hex of inkCases) expect(contrastOf(hex, inkOn(hex))).toBeGreaterThanOrEqual(doom.accentContrast.text)
  })

  it("refuses fewer than three colours, more than eight, and a value that is not a hex", () => {
    expect(refusal({ colours: colours(2) })).toMatch(/three colours or more/)
    expect(refusal({ colours: colours(9) })).toMatch(/too many to tell apart/)
    expect(refusal({ colours: [...colours(2), { name: "Odd", hex: "blue" }] })).toMatch(/six-digit hex/)
  })
})
