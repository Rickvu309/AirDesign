import * as doom from "@airdesign/doom"

export function scaleAround(view: doom.Doom, id: doom.NodeId, shape: doom.FilmShape): number {
  const was = doom.deckOf(view).size
  if (doom.shapeOf(was) === shape) return 1
  const holder = doom.propOf(view.nodes.get(id), "parent")?.id
  const node = holder === undefined || holder === null ? undefined : view.nodes.get(holder)
  const now = doom.shapeSizes[shape]
  if (node === undefined || doom.propOf(node, "timing") !== undefined) return Math.min(now.w / was.w, now.h / was.h)
  return scaleOf(view, node.id, shape)
}

export const scaleOf = (view: doom.Doom, id: doom.NodeId, shape: doom.FilmShape): number =>
  doom.propOf(view.nodes.get(id), "motion")?.shapes?.[shape]?.scale ?? scaleAround(view, id, shape)
