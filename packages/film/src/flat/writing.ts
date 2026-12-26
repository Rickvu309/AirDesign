import { multiplyMatrix } from "@airdesign/doom"
import { type Layer, setMatrix, type Tools } from "./brush.js"
import { by, type Matrix, shapedBy } from "./geometry.js"
import type { TypePiece, Typeface } from "./type-pieces.js"
import { emUnits } from "./typeface.js"

export function pieceMatrix({ now, box }: TypePiece, matrix: Matrix): Matrix {
  if (now === undefined) return matrix
  return multiplyMatrix(
    multiplyMatrix(matrix, by(now.x + box.x, now.y + box.y)),
    multiplyMatrix(shapedBy(now, box), by(-box.x, -box.y)),
  )
}

export function writer({ path }: Tools, typeface: Typeface) {
  const outlines = new Map<string, Path2D>()

  function outlineOf(piece: TypePiece, id: number): Path2D {
    const key = `${piece.face.family}\n${piece.face.variations}\n${String(id)}`
    const held = outlines.get(key)
    if (held !== undefined) return held
    const drawn = path(typeface.outline(piece.face, id))
    outlines.set(key, drawn)
    return drawn
  }

  return function write({ brush, region }: Layer, piece: TypePiece, matrix: Matrix) {
    const unit = piece.size / emUnits
    brush.fillStyle = piece.color
    for (const glyph of piece.glyphs) {
      setMatrix(brush, multiplyMatrix(matrix, [unit, 0, 0, unit, glyph.x, glyph.y]), region)
      brush.fill(outlineOf(piece, glyph.id))
    }
    if (piece.bars === undefined) return
    setMatrix(brush, matrix, region)
    for (const { x, y, w, h } of piece.bars) brush.fillRect(x, y, w, h)
  }
}
