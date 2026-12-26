import { applyMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { by, type Matrix } from "./geometry.js"
import { type Moment, noticed } from "./mean.js"
import { type Mover, type Now, resting } from "./motion.js"
import { posed } from "./posed.js"
import { squeezes, type Way } from "./smear.js"
import type { Area, PlacedGlyph, TypePiece } from "./type-pieces.js"
import { pieceMatrix } from "./writing.js"

type Part = { readonly piece: TypePiece; readonly glyph?: PlacedGlyph; readonly bar?: Area }

const partsOf = (piece: TypePiece): readonly Part[] => [
  ...piece.glyphs.map((glyph) => ({ piece, glyph })),
  ...(piece.bars ?? []).map((bar) => ({ piece, bar })),
]

const alike = (one: Area | undefined, other: Area | undefined) =>
  one?.x === other?.x && one?.y === other?.y && one?.w === other?.w && one?.h === other?.h

const sameKind = (one: Part, other: Part | undefined) =>
  one.glyph?.id === other?.glyph?.id &&
  one.bar?.w === other?.bar?.w &&
  one.bar?.h === other?.bar?.h &&
  alike(one.piece.clip, other?.piece.clip) &&
  one.piece.color === other?.piece.color &&
  steady(one.piece.now ?? resting, other.piece.now ?? resting)

const spotOf = ({ glyph, bar }: Part) => glyph ?? bar ?? { x: 0, y: 0 }

const fades = 0.1
const softens = 1.5

const steady = (one: Now, other: Now) =>
  one.ink === other.ink &&
  one.reveal === other.reveal &&
  Math.abs(one.opacity - other.opacity) <= fades &&
  Math.abs(one.blur - other.blur) <= softens

type Known = {
  readonly mover: Mover
  readonly piecesOf: (node: Resolved, beat: number) => readonly TypePiece[]
}

export type Trails = (at: number) => Way

export function trailer({ mover, piecesOf }: Known) {
  return function trailsOf(source: Resolved, way: Way, moment: Moment): Trails | null {
    const { open, close } = moment
    const [first, last] = [mover.now(source.id, open), mover.now(source.id, close)]
    if (!steady(first, last)) return null
    const known = new Map<number, { readonly stands: Matrix; readonly parts: readonly Part[] }>()
    const at = (beat: number) => {
      const held = known.get(beat)
      if (held !== undefined) return held
      const { node, matrix } = posed(source, mover.now(source.id, beat), way(beat))
      const made = { stands: matrix, parts: piecesOf(node, beat).flatMap(partsOf) }
      known.set(beat, made)
      return made
    }
    const middle = at((open + close) / 2).parts
    const placed = (index: number, beat: number): Matrix => {
      const { stands, parts } = at(beat)
      const mine = spotOf(middle[index]!)
      const part = parts[index] ?? middle[index]!
      const { x, y } = spotOf(part)
      return multiplyMatrix(pieceMatrix(part.piece, stands), by(x - mine.x, y - mine.y))
    }
    const firsts = middle.flatMap(({ piece }, index) => (piece === middle[index - 1]?.piece ? [] : [index]))
    const together = (beat: number) => {
      const { parts } = at(beat)
      if (parts.length !== middle.length) return false
      let first = 0
      return middle.every((part, index) => {
        if (!sameKind(part, parts[index])) return false
        if (part.piece !== middle[index - 1]?.piece) first = index
        if (parts[index]!.piece === parts[first]!.piece) return true
        const spot = spotOf(part)
        const [mine, led] = [placed(index, beat), placed(first, beat)].map((matrix) => applyMatrix(matrix, spot))
        return Math.hypot(mine!.x - led!.x, mine!.y - led!.y) < noticed
      })
    }
    if (!together(open) || !together(close)) return null
    const trails: Trails = (index) => (beat) => placed(firsts[index]!, beat)
    return firsts.some((_, index) => squeezes(trails(index), moment)) ? null : trails
  }
}
