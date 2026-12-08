import * as doom from "@airdesign/doom"

import { block } from "../catalog/index.js"
import { slideLineProblems as lineProblems } from "../catalog/slide-line-problems.js"
import { problemRules } from "../problem-rules.js"
import type { Format } from "../variables/index.js"

const measure = doom.measureWith({})

export function drawnBlock(name: string, props: object, theme: doom.Theme, size: Format["size"], room = {}) {
  const tree = block(name, props, { theme, size, room })
  const root = typeof tree.props === "object" ? tree.props : {}
  const child = { ...tree, props: { ...root, box: { ...root.box!, ...room } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [child] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  const named = (want: string) => {
    const find = (nodes: readonly doom.Resolved[], x: number, y: number): doom.Box | undefined => {
      for (const node of nodes) {
        const at = { x: x + node.box.x, y: y + node.box.y }
        if (doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") === want) return { ...node.box, ...at }
        const inner = find(node.children, at.x - (node.box.fit?.origin.x ?? 0), at.y - (node.box.fit?.origin.y ?? 0))
        if (inner !== undefined) return inner
      }
      return undefined
    }
    return find(layers, 0, 0)!
  }
  return {
    problems: [
      ...doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
      ...lineProblems(grown.doom, layers, "all"),
    ],
    named,
  }
}
