import { type Resolved, roundedRectPath } from "@airdesign/doom"
import { type Brush, lay, type Region, setMatrix, type Sheets, type Tools } from "./brush.js"
import type { shadower } from "./effects.js"
import { around, cornersIn, grown, type Matrix, shared, zoomOf } from "./geometry.js"
import type { At, Drawing } from "./filmed.js"
import type { Now } from "./motion.js"
import { unseen } from "./reach.js"
import type { Way } from "./smear.js"
import type { Trails } from "./trails.js"
import type { TypePiece } from "./type-pieces.js"
import { pieceMatrix, type writer } from "./writing.js"

export const within = (value: number) => Math.min(1, Math.max(0, value))

export function uncover(
  brush: Brush,
  { reveal, side }: Now,
  { w, h }: { readonly w: number; readonly h: number },
  reach: number,
) {
  if (reveal >= 1) return
  const kept = within(reveal)
  const [left, top] = [side === "right" ? w * (1 - kept) : -reach, side === "bottom" ? h * (1 - kept) : -reach]
  const right = side === "left" ? w * kept : w + reach
  const bottom = side === "top" ? h * kept : h + reach
  brush.beginPath()
  brush.rect(left, top, right - left, bottom - top)
  brush.clip()
}

type Letters = {
  readonly tools: Tools
  readonly pool: Sheets
  readonly shades: ReturnType<typeof shadower>
  readonly write: ReturnType<typeof writer>
  readonly piecesOf: (node: Resolved, beat: number) => readonly TypePiece[]
}
type On = At & {
  readonly trails?: Trails
  readonly smeared?: (at: At, trail: Way, reach: Region, draw: Drawing) => void
}

export function lettering({ tools: { path }, pool, shades, write, piecesOf }: Letters) {
  return function paintText({ trails, smeared, ...at }: On, node: Resolved, now: Now, matrix: Matrix) {
    const { layer, beat } = at
    const { brush, region } = layer
    const pieces = piecesOf(node, beat)
    if (pieces.length === 0) return
    brush.save()
    setMatrix(brush, matrix, region)
    uncover(brush, now, node.box, 4_000)
    if (node.text?.overflow === "clip") brush.clip(path(roundedRectPath(node.box.w, node.box.h, [0, 0, 0, 0])))
    for (const [index, piece] of pieces.entries()) {
      const opacity = within(piece.now?.opacity ?? 1)
      if (opacity <= unseen) continue
      const placed = pieceMatrix(piece, matrix)
      brush.save()
      if (piece.clip !== undefined) {
        setMatrix(brush, matrix, region)
        const { x, y, w, h } = piece.clip
        brush.beginPath()
        brush.rect(x, y, w, h)
        brush.clip()
      }
      const blur = (piece.now?.blur ?? 0) * zoomOf(placed)
      const inked = around(cornersIn(placed, grown(piece.box, piece.size * 0.35)))
      const ink = (into: At) => {
        write(into.layer, piece, into.matrix)
      }
      const drawn = (into: At) => {
        if (trails === undefined || smeared === undefined) ink(into)
        else smeared(into, trails(index), inked, ink)
      }
      if (blur < 0.25) {
        brush.globalAlpha *= opacity
        drawn({ ...at, matrix: placed })
      } else {
        const reach = grown(inked, blur * 3 + 2)
        const wide = shared(reach, region)
        if (wide.w > 0) {
          const sharp = pool.take(wide)
          drawn({ ...at, layer: sharp, matrix: placed })
          const soft = shades.soften(sharp, blur)
          lay(layer, soft, opacity * brush.globalAlpha)
          pool.give(soft)
        }
      }
      brush.restore()
    }
    brush.restore()
  }
}
