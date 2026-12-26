import * as doom from "@airdesign/doom"
import type { Move, Motion, NodeId } from "@airdesign/doom"

type Reads = {
  readonly motionOf: (layer: NodeId) => Motion
  readonly long: (layer: NodeId, move: Move) => number
  readonly known: Map<Move, Span>
}
type Span = { readonly start: number; readonly end: number }

const nearly = 1e-6

export const readsIn = (view: doom.Doom): Reads => ({
  motionOf: (layer) => doom.propOf(view.nodes.get(layer), "motion") ?? { moves: [] },
  known: new Map(),
  long: (layer, move) => doom.lengthAlone(view, view.nodes.get(layer), move),
})

export function spanOf(reads: Reads, layer: NodeId, move: Move): Span {
  const found = reads.known.get(move)
  if (found !== undefined) return found
  reads.known.set(move, { start: 0, end: 0 })
  const span = workedOut(reads, layer, move)
  reads.known.set(move, span)
  return span
}

function workedOut(reads: Reads, layer: NodeId, move: Move): Span {
  const long = reads.long(layer, move)
  const mark = move.with ?? move.after ?? move.before
  const from = (start: number): Span => {
    const begins = Math.max(0, start + (move.plus ?? 0))
    return { start: begins, end: begins + long }
  }
  if (mark === undefined) return from(move.at ?? 0)
  const { moves } = reads.motionOf(mark.layer)
  const earlier = mark.layer === layer && moves.includes(move) ? moves.slice(0, moves.indexOf(move)) : moves
  const named = mark.move === undefined ? earlier : moves.filter(({ id }) => id === mark.move)
  if (named.length === 0) return from(0)
  const spans = named.map((each) => spanOf(reads, mark.layer, each))
  if (move.after !== undefined) return from(Math.max(...spans.map(({ end }) => end)))
  const first = Math.min(...spans.map(({ start }) => start))
  return from(move.with === undefined ? first - long : first)
}

export type Ordered = Span & { readonly move: Move; readonly begun: boolean }

export function orderedAt(reads: Reads, layer: NodeId, beat: number): readonly Ordered[] {
  return reads
    .motionOf(layer)
    .moves.map((move) => {
      const { start, end } = spanOf(reads, layer, move)
      return { move, start, end, begun: start <= beat + nearly }
    })
    .toSorted((one, other) => one.start - other.start)
}

export function lengthIn(view: doom.Doom, layer: NodeId, move: Move): number {
  const { at: _at, with: _with, after: _after, before: _before, plus: _plus, ...alone } = move
  return spanOf(readsIn(view), layer, alone).end
}
