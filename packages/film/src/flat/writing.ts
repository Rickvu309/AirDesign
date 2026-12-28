import { multiplyMatrix } from "@airdesign/doom"
import { type Layer, setMatrix, type Tools } from "./brush.js"
import { by, type Matrix, shapedBy, zoomOf } from "./geometry.js"
import type { TypePiece, Typeface } from "./type-pieces.js"
import { stamps } from "./glyph-paint.js"
import { emUnits } from "./typeface.js"

export function pieceMatrix({ now, box }: TypePiece, matrix: Matrix): Matrix {
  if (now === undefined) return matrix
  return multiplyMatrix(
    multiplyMatrix(matrix, by(now.x + box.x, now.y + box.y)),
    multiplyMatrix(shapedBy(now, box), by(-box.x, -box.y)),
  )
}

const keyOf = ({ face: { family, variations } }: TypePiece, id: number) => `${family}\n${variations}\n${String(id)}`

export function writer(tools: Tools, typeface: Typeface) {
  const { path } = tools
  const stamp = stamps(tools)
  const outlines = new Map<string, Path2D>()

  function outlineOf(piece: TypePiece, id: number): Path2D {
    const key = keyOf(piece, id)
    const held = outlines.get(key)
    if (held !== undefined) return held
    const drawn = path(typeface.outline(piece.face, id))
    outlines.set(key, drawn)
    return drawn
  }

  return function write(layer: Layer, piece: TypePiece, matrix: Matrix) {
    const { brush, region } = layer
    const unit = piece.size / emUnits
    brush.fillStyle = piece.color
    for (const glyph of piece.glyphs) {
      const paint = typeface.paint(piece.face, glyph.id)
      if (paint !== undefined) {
        const part = piece.size / paint.em
        setMatrix(brush, multiplyMatrix(matrix, [part, 0, 0, part, glyph.x, glyph.y]), region)
        stamp(layer, keyOf(piece, glyph.id), paint, piece.color, piece.size * zoomOf(matrix))
        continue
      }
      setMatrix(brush, multiplyMatrix(matrix, [unit, 0, 0, unit, glyph.x, glyph.y]), region)
      brush.fill(outlineOf(piece, glyph.id))
    }
    if (piece.bars === undefined) return
    setMatrix(brush, matrix, region)
    for (const { x, y, w, h } of piece.bars) brush.fillRect(x, y, w, h)
  }
}
