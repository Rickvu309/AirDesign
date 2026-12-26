import type { Resolved } from "@airdesign/doom"
import type { Region } from "./brush.js"
import { radiusOf, shadowReach, shadowsIn } from "./effects.js"
import { around, cornersIn, grown, joined, type Matrix, nowhere, zoomOf } from "./geometry.js"
import type { Moment } from "./mean.js"
import type { Mover } from "./motion.js"
import { posed } from "./posed.js"
import type { Way } from "./smear.js"
import type { TypePiece } from "./type-pieces.js"
import { pieceMatrix } from "./writing.js"

export const unseen = 0.002

type Known = {
  readonly mover: Mover
  readonly piecesOf: (node: Resolved, beat: number) => readonly TypePiece[]
  readonly bodies?: ReadonlyMap<string, Resolved>
}

export function reacher({ mover, piecesOf, bodies }: Known) {
  function reachOf(source: Resolved, parent: Matrix, beat: number): Region {
    const now = mover.now(source.id, beat)
    if (source.opacity * now.opacity <= unseen) return nowhere
    const { node, matrix, inside, shadows } = posed(source, now, parent)
    const { w, h } = node.box
    const strokes =
      node.strokes.length === 0 ? 0 : (node.stroke?.weight ?? 0) * (node.geometry?.kind === "line" ? 6 : 2)
    let region = around(cornersIn(matrix, grown({ x: 0, y: 0, w, h }, strokes + 1)))
    const paths = node.geometry?.kind === "preset" || node.geometry?.kind === "path" || node.geometry?.kind === "line"
    if (paths) region = grown(region, Math.max(w, h) * 0.25 * zoomOf(matrix))
    for (const piece of piecesOf(node, beat))
      region = joined(region, around(cornersIn(pieceMatrix(piece, matrix), grown(piece.box, piece.size * 0.35))))
    if (!node.clip) for (const child of node.children) region = joined(region, reachOf(child, inside, beat))
    const soft = now.blur + radiusOf(node, "layerBlur") / 2
    const old = now.body < 1 ? bodies?.get(source.id) : undefined
    const oldReach = old === undefined ? 0 : shadowReach(shadowsIn(old, mover.now(old.id, beat).lift).under) * 2
    return grown(
      region,
      (Math.max(shadowReach([...shadows.under, ...shadows.traced]), oldReach) + soft * 3) * zoomOf(matrix) + 2,
    )
  }

  function spots(source: Resolved, parent: Matrix, beat: number, into: { x: number; y: number }[] = []) {
    const { node, matrix, inside } = posed(source, mover.now(source.id, beat), parent)
    into.push(...cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h }))
    if (mover.type(source.id).length > 0)
      for (const piece of piecesOf(node, beat)) into.push(...cornersIn(pieceMatrix(piece, matrix), piece.box))
    for (const child of node.children) spots(child, inside, beat, into)
    return into
  }

  const furthest = (nodes: readonly Resolved[], way: Way, { open, close }: Moment) => {
    const [from, to] = [open, close].map((beat) => nodes.flatMap((node) => spots(node, way(beat), beat)))
    return from!.reduce((most, { x, y }, at) => {
      const end = to![at]
      return end === undefined ? most : Math.max(most, Math.hypot(end.x - x, end.y - y))
    }, 0)
  }

  return { reachOf, furthest }
}
