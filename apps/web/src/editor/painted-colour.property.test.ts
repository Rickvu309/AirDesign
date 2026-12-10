import * as doom from "@airdesign/doom"
import { block, blocks, formats, styles } from "@airdesign/taste"
import fc from "fast-check"
import { expect, it } from "vitest"

import { geometryOf } from "@/editing/slide-geometry"
import type { PanelControl } from "@/design/panel"
import { changeWrites, nodeModel } from "./design-panel/index"
import { landed } from "./testing/doom-fixtures"

const theme = styles.find(({ id }) => id === "house")!.theme
const { size } = formats[0]!

type Layer = { readonly block: string; readonly layer: string }

const drawings = new Map(
  blocks().flatMap(({ name }) => {
    try {
      const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block(name, {}, { theme, size })] }] })
      return [[name, grown] as const]
    } catch {
      return []
    }
  }),
)

const filled = [...drawings].flatMap(([name, { doom: fold }]) =>
  [...fold.nodes.values()].flatMap((node): readonly Layer[] => {
    const fills = doom.propOf(node, "fills") ?? []
    const layer = doom.propOf(node, "name")
    return fills.length === 1 && fills[0]!.kind === "solid" && layer !== undefined ? [{ block: name, layer }] : []
  }),
)

const paled = (node: doom.Node) =>
  (doom.propOf(node, "fills") ?? []).some((paint) => paint.opacity !== undefined && paint.opacity < 1)

const controls = (view: doom.Doom, id: doom.NodeId, slides: readonly doom.NodeId[]): readonly PanelControl[] =>
  nodeModel({ view, id, theme, slides }).sections.flatMap((section) => section.strips.flat())

const channel = fc.integer({ min: 0, max: 255 }).map((value) => value.toString(16).padStart(2, "0").toUpperCase())

it("paints a typed fill as the colour typed, and shows the person every opacity that pales it", () => {
  const blocksHeld = new Set(filled.map(({ block: name }) => name))
  console.info(`painted-colour covers ${String(blocksHeld.size)} of ${String(blocks().length)} blocks`)
  fc.assert(
    fc.property(fc.constantFrom(...filled), fc.tuple(channel, channel, channel), ({ block: name, layer }, rgb) => {
      const grown = drawings.get(name)!
      const view = grown.doom
      const node = [...view.nodes.values()].find((each) => doom.propOf(each, "name") === layer)!
      const shown = controls(view, node.id, grown.slides)
      const opacity = shown.find((control) => control.field === "opacity")
      expect(opacity?.value, `${name} "${layer}" hides its opacity`).toBe(
        Math.round((doom.propOf(node, "opacity") ?? 1) * 100_000),
      )
      const paint = shown.find((control) => control.trait === "fills" && control.field === "paint")!
      const typed = `#${rgb.join("").toLowerCase()}` as doom.Color
      const geometry = geometryOf(doom.resolveSlide(view, grown.slides[0]!, doom.measureWith({})))
      const writes = changeWrites({ view, ids: [node.id], geometry, size, slides: grown.slides }, paint, {
        solid: typed,
      })
      const after = landed(view, writes).nodes.get(node.id)!
      expect(doom.propOf(after, "fills")?.[0]).toMatchObject({ kind: "solid", color: typed })
    }),
    { numRuns: 60 },
  )
})

it("pales at most 47 kit blocks' fills by an opacity the panel does not show, a ceiling that only goes down", () => {
  const hidden = [...drawings]
    .filter(([, { doom: fold }]) => [...fold.nodes.values()].some(paled))
    .map(([name]) => name)
  console.info(`fills paled out of sight in ${String(hidden.length)} blocks: ${hidden.join(", ")}`)
  expect(hidden.length).toBeLessThanOrEqual(47)
})
