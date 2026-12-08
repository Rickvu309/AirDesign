import * as doom from "@airdesign/doom"

import type { TemplateNode } from "../tree/index.js"
import { resolvedTree } from "../catalog/index.js"
import { iconProblems } from "../icon-problems.js"
import type { Kit } from "../parts/index.js"
import { kitFor } from "../parts/index.js"
import { problemRules } from "../problem-rules.js"
import { styles } from "../variables/index.js"
import { type Format, formats, variablesOf } from "../variables/index.js"

export type Look = { readonly label: string; readonly id: string; readonly theme: doom.Theme; readonly format: Format }

export const looks: readonly Look[] = styles.flatMap(({ id, theme }) =>
  formats.map((format) => ({ label: `${id} / ${format.name}`, id, theme, format })),
)

type DrawnLayer = {
  readonly name: string
  readonly box: doom.Box
  readonly resolved: doom.Resolved
  readonly stored: doom.Node
}

const estimate = doom.measureWith({})

export function drawnPart(build: (kit: Kit) => TemplateNode, { theme, format }: Look) {
  const sample = {
    type: "frame",
    name: "Sample",
    props: {
      box: {
        x: "{layout.margin.side}",
        y: "{layout.region.body.y}",
        w: "{layout.region.body.w}",
        h: "{layout.region.body.h}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [build(kitFor({ name: "Sample" }, { variables: variablesOf(theme, format.size) }))],
  } as const
  const tree = resolvedTree("Sample", sample, { theme, size: format.size })
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const layers: DrawnLayer[] = []
  const flat = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const box = { ...node.box, x: at.x + node.box.x, y: at.y + node.box.y }
      layers.push({ name: doom.propOf(stored, "name") ?? "", box, resolved: node, stored })
      flat(node.children, box)
    }
  }
  flat(doom.resolveSlide(grown.doom, slide, estimate), { x: 0, y: 0 })
  return {
    problems: doom.layoutProblems(grown.doom, [slide], estimate, problemRules),
    icons: iconProblems(grown.doom, [slide]),
    layers,
    layer: (name: string) => {
      const found = layers.find((each) => each.name === name)
      if (found === undefined) throw new Error(`no layer named ${name}`)
      return found
    },
  }
}
