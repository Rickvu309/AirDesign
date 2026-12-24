import { spend, type Tally } from "../layout/index.js"
import { type Doom, type NodeId, propOf, type Rect, type Resolved } from "../model/index.js"
import type { Placed } from "./layout-overlaps.js"
import { painted } from "./layout-paint.js"

const mostParts = 256

export function drawnParts(
  slide: { readonly doom: Doom; readonly tally: Tally },
  node: Resolved,
  laid: readonly Placed[],
): readonly Rect[] {
  const layout = propOf(slide.doom.nodes.get(node.id as NodeId), "layout")
  const art = !node.mask && !painted(node) && (layout === undefined || layout.mode === "none")
  if (!art || laid.length === 0 || laid.some((kid) => kid.inks.length > 0)) return []
  const kids = laid.map((kid) => (kid.parts.length > 0 ? kid.parts : kid.content === null ? [] : [kid.content]))
  const count = kids.reduce((sum, parts) => sum + parts.length, 0)
  spend(slide.tally, Math.min(count, mostParts))
  return count > mostParts ? [] : kids.flat()
}
