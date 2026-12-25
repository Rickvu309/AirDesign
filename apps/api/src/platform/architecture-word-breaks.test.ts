import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { BlockPropertyError, block, blocks, formats, guide, rebuildOf, variablesOf } from "@airdesign/taste"
import { looksNamed } from "@airdesign/taste/testing"
import { beforeAll, describe, expect, it } from "vitest"
import { bakeMeasure } from "./bake-measure.js"
import { FontSource } from "./font-source.js"

const served = new FontSource(undefined)
const architecture = new Set(
  blocks()
    .map(({ name }) => name)
    .filter((name) => guide(`kit/${name}`, "deck")!.markdown.includes("\n## Fit\n")),
)

const geist = { heading: "Geist", body: "Geist" }
const growths = [
  ["its default box", 0],
  ["its minimum", 1],
  ["1.5 times its minimum", 1.5],
] as const

const spaced = /\s/u
const hyphens = new Set(["-", "‐", "­"])
const breaksAt = (chars: string, at: number) =>
  spaced.test(chars[at - 1] ?? " ") || spaced.test(chars[at] ?? " ") || hyphens.has(chars[at - 1]!)

type Break = { readonly layer: string; readonly text: string; readonly before: string; readonly after: string }

function wordBreaks(fold: doom.Doom, layers: readonly doom.Resolved[]): readonly Break[] {
  const found: Break[] = []
  const walk = (layer: doom.Resolved) => {
    const node = fold.nodes.get(doom.readNodeId(layer.id)!)
    const chars = doom.propOf(node, "text")?.chars
    if (layer.text !== null && chars !== undefined)
      for (const [at, { start }] of layer.text.lines.entries())
        if (at > 0 && !breaksAt(chars, start))
          found.push({
            layer: doom.propOf(node, "name") ?? layer.id,
            text: chars,
            before: chars.slice(Math.max(0, start - 10), start),
            after: chars.slice(start, start + 10),
          })
    layer.children.forEach(walk)
  }
  layers.forEach(walk)
  return found
}

const skips: ReadonlyMap<string, { readonly reason: string; readonly expires: string; readonly approval: string }> =
  new Map()

beforeAll(async () => {
  await loadFontLayout()
})

describe("architecture blocks painted with the served fonts", () => {
  it("lists the architecture family", () => {
    expect(architecture.size).toBeGreaterThan(50)
  })

  for (const { name: format, size } of formats)
    for (const { label: id, theme: own } of looksNamed("house", "midnight", "clinical", "consulting/dense"))
      for (const { name, forms } of blocks(variablesOf(own, size), own).filter(({ name }) => architecture.has(name)))
        it(`breaks no word inside a card in ${name} in ${id} / ${format}`, async () => {
          if (skips.has(name)) return
          const theme = { ...own, fonts: geist }
          const { origin } = block(name, {}, { theme, size }).props as doom.Props
          for (const { form, minimum } of forms)
            for (const [label, by] of growths) {
              const box =
                by === 0
                  ? {}
                  : {
                      w: Math.round(minimum.w * by),
                      ...(minimum.h === undefined ? {} : { h: Math.round(minimum.h * by) }),
                    }
              let base: doom.TreeNode
              try {
                base = rebuildOf({ ...origin, form }, {}, { theme, size, room: box }).base
              } catch (error) {
                if (error instanceof BlockPropertyError) continue
                throw error
              }
              const props = base.props as doom.Props
              const tree = by === 0 ? base : { ...base, props: { ...props, box: { ...props.box, x: 0, y: 0, ...box } } }
              const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
              const slide = grown.slides[0]!
              const frame = doom.childrenOf(grown.doom, slide)[0]!.id as doom.NodeId
              const painted = await bakeMeasure(served, grown.doom, frame, () => false)
              if (painted === "fonts") throw new Error("fonts")
              const layers = doom.resolveSlide(grown.doom, slide, painted)
              expect(wordBreaks(grown.doom, layers), `${name} ${form} at ${label}`).toEqual([])
            }
        }, 20_000)
})
