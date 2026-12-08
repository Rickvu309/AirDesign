import { type Doom, type NodeId, childrenOf, deckOf, propOf } from "@airdesign/doom"

import { definitionNamed } from "./catalog/index.js"
import { deckStyle } from "./variables/index.js"

export type IconProblem = { readonly node: NodeId; readonly code: "icon-off-style"; readonly style: string }

const isArchitectureDiagram = (block: string) => definitionNamed(block)?.family === "architecture-diagrams"

export function iconProblems(doom: Doom, slides: readonly NodeId[]): readonly IconProblem[] {
  const style = deckStyle(deckOf(doom).theme)
  if (style.icons !== "none") return []
  const found: IconProblem[] = []
  const walk = (id: NodeId) => {
    for (const child of childrenOf(doom, id)) {
      if (propOf(child, "hidden") === true) continue
      const origin = propOf(child, "origin")
      if (origin !== undefined && isArchitectureDiagram(origin.block)) continue
      if (propOf(child, "geometry")?.kind === "icon")
        found.push({ node: child.id, code: "icon-off-style", style: style.name })
      walk(child.id)
    }
  }
  slides.forEach(walk)
  return found
}
