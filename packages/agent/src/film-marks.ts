import * as doom from "@airdesign/doom"

import { readsIn, spanOf } from "./acts/when.js"
import { type Fields, wrongIn } from "./film-photos.js"
import type { OperationContext } from "./operation.js"

export type Marked = NonNullable<doom.Move["with"]>

export const motionOf = (view: doom.Doom, layer: doom.NodeId): doom.Motion =>
  doom.propOf(view.nodes.get(layer), "motion") ?? { moves: [] }

export const plain = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const handleOf = (value: unknown): Fields | undefined => (plain(value) && "layer" in value ? value : undefined)

export function layerBeside(at: OperationContext, field: string, value: unknown, layer: doom.NodeId, before = false) {
  const { id } = at.node(value, field)
  const shots = doom.slidesOf(at.view).map((slide) => slide.id)
  const [theirs, ours] = [id, layer].map((each) => shots.indexOf(doom.slideOf(at.view, each) ?? each))
  if (shots.includes(id) || (theirs !== ours && !(before && theirs === ours! - 1)))
    wrongIn(at)(field, `Give a layer of the same shot${before ? ", or of the shot before it" : ""}.`)
  return id
}

function outermost(at: OperationContext, field: string, list: readonly unknown[]): unknown {
  const reads = readsIn(at.view)
  const ends = /after$/.test(field)
  const far = list.map((each) => {
    const handle = handleOf(each) ?? wrongIn(at)(field, "Give a layer, or moves that animate answered.")
    const { id } = at.node(handle.layer, field)
    const move = motionOf(at.view, id).moves.find((own) => own.id === handle.move)
    if (move === undefined) return ends ? Infinity : -Infinity
    const { start, end } = spanOf(reads, id, move)
    return ends ? end : start
  })
  return list[far.indexOf(ends ? Math.max(...far) : Math.min(...far))]
}

export function markOf(at: OperationContext, field: string, given: unknown, { layer, move }: Marked): Marked {
  if (Array.isArray(given) && given.length === 0)
    return wrongIn(at)(field, "The list is empty. Name what it waits for.")
  const value = Array.isArray(given) ? outermost(at, field, given as readonly unknown[]) : given
  const handle = handleOf(value)
  const id = layerBeside(at, field, handle?.layer ?? value, layer)
  const { moves } = motionOf(at.view, id)
  const named = handle?.move ?? moves.findLast((each) => id !== layer || each.id !== move)?.id
  if (named === undefined)
    return id === layer ? wrongIn(at)(field, "A move can't wait for itself. Name another one.") : { layer: id }
  if (!moves.some((each) => each.id === named))
    wrongIn(at)(field, `${id} has no move ${String(named)}. get({ target: "${id}" }).moves lists them.`)
  if (id === layer && named === move) wrongIn(at)(field, "A move can't wait for itself. Name another one.")
  return { layer: id, move: named as number }
}
