import type { BufferGeometry, Mesh } from "three"
import { outlineOf } from "./outline.js"
import type { Box, Piece } from "./pieces.js"
import { highOf, holds } from "./plan.js"
import { raised } from "./raised.js"
import type { Read } from "./read.js"
import { coloursOf, meshOf, pieceSkin, type Shared, stateOf } from "./skin.js"

const hair = 0.35
const widestFace = 40

function solidsOf(read: Read, unit: number, tall: readonly Box[]) {
  const { pieces, data, width, height } = read
  const highs = pieces.map((piece) =>
    highOf(
      piece,
      unit,
      tall.some((box) => holds(box, piece)),
    ),
  )
  const geometry = raised(
    pieces.map((piece, index) => {
      const high = highs[index]!
      const thin = Math.sqrt(piece.cells.length / Math.max(piece.width, piece.height))
      const round = Math.min(high * 0.3, 0.9 * unit, thin * 0.16 * unit)
      return { shapes: outlineOf(piece, data, width), high, round, index }
    }),
    widestFace * unit,
  ).translate(-width / 2, 0, -height / 2)
  const pick = geometry.getAttribute("pick")
  for (let at = 0; at < pick.count; at++) pick.setXY(at, pick.getX(at) - width / 2, pick.getY(at) - height / 2)
  return { geometry, highs }
}

export type Town = {
  readonly pieces: readonly Piece[]
  readonly highs: readonly number[]
  readonly state: ReturnType<typeof stateOf>
  readonly mesh: Mesh<BufferGeometry>
  readonly seats: (rise: readonly number[]) => readonly number[]
  readonly free: () => void
}

export function townOf(read: Read, side: 1 | -1, unit: number, tall: readonly Box[], shared: Shared): Town {
  const { pieces, sheet } = read
  const { geometry, highs } = solidsOf(read, unit, tall)
  const state = stateOf(pieces.length)
  const colours = coloursOf(pieces.map(({ own, deep }) => [own, deep + 1]))
  const skins = pieceSkin(sheet, colours, state, side, shared)
  return {
    pieces,
    highs,
    state,
    mesh: meshOf(geometry, skins),
    seats(rise) {
      const tops: number[] = []
      return pieces.map(({ under }, index) => {
        const base = under < 0 ? hair * unit : tops[under]!
        tops.push(base + highs[index]! * rise[index]! + hair * unit)
        return base
      })
    },
    free() {
      for (const each of [geometry, colours, state.texture, skins.skin, skins.shade]) each.dispose()
    },
  }
}
