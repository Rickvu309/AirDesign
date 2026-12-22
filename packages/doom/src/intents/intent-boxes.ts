import { endsReached, measureWith, solveLayout, unitOn, unitsAround } from "../layout/index.js"
import type { Doom, LayoutBox, NodeId } from "../model/index.js"
import { descendantsOf, propOf, slideOf } from "../model/index.js"
import type { Draft } from "./intent-draft.js"

export function joinedTops(doom: Doom, slide: NodeId, ids: readonly NodeId[]): ReadonlySet<NodeId> {
  const asked = new Set(ids.flatMap((id) => unitOn(doom, slide, id) ?? []))
  const reaching: NodeId[] = [...ids]
  for (const node of descendantsOf(doom, slide)) {
    const line = propOf(node, "geometry")
    if (line?.kind !== "line" || unitOn(doom, slide, node.id) === undefined) continue
    for (const end of [line.start, line.end]) {
      if (!("node" in end)) continue
      const ends = unitsAround(doom, slide, end.node)
      if (ends.length === 0 || ends.some((unit) => asked.has(unit))) reaching.push(node.id)
    }
  }
  return endsReached(doom, slide, reaching)
}

export function sourceBoxes(draft: Draft, ids: readonly NodeId[]): ReadonlyMap<NodeId, LayoutBox> | undefined {
  if (draft.reading.boxes !== undefined) return draft.reading.boxes
  const measure = draft.reading.measure ?? measureWith({})
  const slides = new Set<NodeId>()
  for (const id of ids) {
    const slide = slideOf(draft.doom, id)
    if (slide !== undefined) slides.add(slide)
  }
  const solved = new Map<NodeId, LayoutBox>()
  for (const slide of slides)
    for (const [id, box] of solveLayout(draft.doom, slide, measure, undefined, joinedTops(draft.doom, slide, ids)))
      solved.set(id, box)
  return solved.size === 0 ? undefined : solved
}
