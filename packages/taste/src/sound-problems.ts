import { type Box, type Doom, type Node, type NodeId, childrenOf, descendantsOf, propOf } from "@airdesign/doom"

import { cornersOf, holdsBox as holds, nearestFit, panelOutline } from "./panel-room.js"

export type SoundProblem = { readonly node: NodeId; readonly code: "sound-cut"; readonly says: string }

const breakOut = "insert it on the slide above the panels to cross the border."

function clear(covers: readonly Box[], box: Box): boolean {
  const { bounds } = cornersOf(box)
  return covers.every((cover) => {
    const over = cornersOf(cover).bounds
    return (
      bounds.right <= over.left || over.right <= bounds.left || bounds.bottom <= over.top || over.bottom <= bounds.top
    )
  })
}

function cut(doom: Doom, node: Node): SoundProblem | undefined {
  const parent = propOf(node, "parent")
  const box = propOf(node, "box")
  const room = parent ? propOf(doom.nodes.get(parent.id), "box") : undefined
  if (!parent || box === undefined || room === undefined) return undefined
  const siblings = childrenOf(doom, parent.id).filter((each) => propOf(each, "hidden") !== true)
  const outline = panelOutline(doom, parent.id)
  const covers = siblings
    .slice(siblings.findIndex(({ id }) => id === node.id) + 1)
    .filter((each) => propOf(each, "origin")?.block === "balloon")
    .flatMap((each) => propOf(each, "box") ?? [])
  const fits = (at: Box) => (outline === undefined || holds(outline, at)) && clear(covers, at)
  if (fits(box)) return undefined
  const fit = nearestFit(fits, box, Math.ceil(Math.max(room.w, room.h)))
  const where = fit && `Move it to x ${String(fit.x)}, y ${String(fit.y)}`
  const says =
    outline !== undefined && !holds(outline, box)
      ? where
        ? `Its panel's outline cuts the letters. ${where} to keep it inside, or ${breakOut}`
        : `Its panel's outline cuts the letters, and no place inside holds this box. Make it smaller, or ${breakOut}`
      : where
        ? `A balloon covers the letters. ${where} to keep it clear, or move the balloon.`
        : `A balloon covers the letters, and no place in the panel clears it. Make it smaller, or move the balloon.`
  return { node: node.id, code: "sound-cut", says }
}

export function soundProblems(doom: Doom, slides: readonly NodeId[]): readonly SoundProblem[] {
  return slides.flatMap((slide) =>
    descendantsOf(doom, slide)
      .filter((node) => propOf(node, "origin")?.block === "sound-effect" && propOf(node, "hidden") !== true)
      .flatMap((node) => cut(doom, node) ?? []),
  )
}
