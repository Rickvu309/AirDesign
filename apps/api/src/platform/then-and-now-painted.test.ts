import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { block, blocks, formats, style } from "@airdesign/taste"
import { beforeAll, expect, it } from "vitest"
import { bakeMeasure } from "./bake-measure.js"
import { FontSource } from "./font-source.js"

const served = new FontSource(undefined)
const { minimum } = blocks().find(({ name }) => name === "then-and-now")!

beforeAll(async () => {
  await loadFontLayout()
})

it.each(formats)("paints then and now at its minimum in $name without parting a hyphenated word", async (format) => {
  const { theme } = style("technical")!
  const tree = block("then-and-now", {}, { theme, size: format.size })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: minimum.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const frame = doom.childrenOf(grown.doom, grown.slides[0]!)[0]!.id as doom.NodeId
  const painted = await bakeMeasure(served, grown.doom, frame, () => false)
  if (painted === "fonts") throw new Error("fonts")
  const lines: string[] = []
  const collect = (node: doom.Resolved) => {
    const text = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "text")
    for (const { start, end } of node.text?.lines ?? []) lines.push(text!.chars.slice(start, end).trimEnd())
    node.children.forEach(collect)
  }
  doom.resolveSlide(grown.doom, grown.slides[0]!, painted).forEach(collect)
  expect(lines.filter((line) => line.endsWith("-"))).toEqual([])
  expect(lines).toContain("Finger-prick calibration")
})
