import { pointsOf } from "./frame.js"
import type { Piece } from "./ink.js"

export type Owned = { readonly piece: Piece; readonly owner: string }
type Bounds = readonly [number, number, number, number]

const boundsOf = ({ strokes }: Piece): Bounds => {
  const points = strokes.flatMap(({ d }) => pointsOf(d))
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

const meets = ([a0, a1, a2, a3]: Bounds, [b0, b1, b2, b3]: Bounds) => a0 < b2 && b0 < a2 && a1 < b3 && b1 < a3

export function outlined(owned: readonly Owned[]): readonly Piece[] {
  if (owned.every(({ owner }) => owner === "self")) return owned.map(({ piece }) => piece)
  const bounds = owned.map(({ piece }) => boundsOf(piece))
  return owned.map(({ piece, owner }, i) => {
    if (piece.group !== undefined || piece.bare === true) return piece
    const over = owned.some(
      (other, k) => other.owner !== owner && other.piece.depth < piece.depth && meets(bounds[i]!, bounds[k]!),
    )
    return over ? { ...piece, group: `${owner} ${String(i)}` } : piece
  })
}
