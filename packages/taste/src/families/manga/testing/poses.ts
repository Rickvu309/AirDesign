import type { OutfitName } from "../outfits.js"
import { type CharacterSpec, drawCharacter } from "../character.js"
import { type HandShape, drawHand, handShapes } from "../hands.js"
import { inked, moved } from "../ink.js"
import { type PoseName, poseNames } from "../poses.js"
import { type Side, sides } from "../skeleton.js"
import { identity } from "../view.js"
import { type Cell, sheetBase } from "./sheet.js"

export const handViews = { palm: 90, back: -90, thumb: 0, edge: 180 } as const

export function handCell(
  hand: HandShape,
  side: Side,
  turn: number,
  at: { readonly x: number; readonly y: number },
  w = 120,
): Cell {
  const view = { turn: side === "left" ? turn : -turn, tilt: 10, lean: 0 }
  const piece = drawHand(hand, side, { wrist: { at: [0, 0, 0], turn: identity }, size: 1, view })
  const strokes = inked([piece], { contour: 0.02, interior: 0.008 })
  const numbers = strokes.flatMap(({ d }) => d.match(/-?\d*\.?\d+/g)!.map(Number))
  const xs = numbers.filter((_, i) => i % 2 === 0)
  const ys = numbers.filter((_, i) => i % 2 === 1)
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const scale = (w - 30) / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0)
  return { ...at, w, h: w, strokes: strokes.map((s) => moved(s, { scale, at: [10 - x0 * scale, 10 - y0 * scale] })) }
}

export function handCells(w = 120): readonly Cell[] {
  return handShapes.flatMap((hand, row) =>
    sides.flatMap((side, s) =>
      Object.values(handViews).map((turn, v) => handCell(hand, side, turn, { x: (s * 4 + v) * w, y: row * w }, w)),
    ),
  )
}

export const poseTurns = [-45, 0, 35, 90, 180] as const

export function poseCells(names: readonly PoseName[] = poseNames, cell = { w: 150, h: 240 }): readonly Cell[] {
  return names.flatMap((name, i) =>
    poseTurns.map((turn, t) => ({
      x: t * cell.w,
      y: i * cell.h,
      ...cell,
      strokes: drawCharacter(
        {
          ...sheetBase,
          look: { ...sheetBase.look, outfit: "casual" },
          pose: { name, joints: {} },
          view: { turn, tilt: 0, lean: 0 },
        },
        { w: cell.w - 10, h: cell.h - 10 },
      ),
    })),
  )
}

const { light: _light, ...unlit } = sheetBase

export const bodyPoses = ["stand", "run", "sit", "point", "punch", "armsCrossed"] as const

export function bodyCells(outfit: OutfitName, light: number | undefined, cell = { w: 150, h: 260 }): readonly Cell[] {
  return bodyPoses.flatMap((name, i) =>
    poseTurns.map((turn, t) => ({
      x: t * cell.w,
      y: i * cell.h,
      ...cell,
      strokes: drawCharacter(
        {
          ...unlit,
          look: { ...sheetBase.look, outfit },
          pose: { name, joints: {} },
          view: { turn, tilt: 0, lean: 0 },
          ...(light === undefined ? {} : { light }),
        },
        { w: cell.w - 10, h: cell.h - 10 },
      ),
    })),
  )
}

export const heldPoses = ["stand", "walk", "run", "sit", "point", "swordReady"] as const

export function heldCells(holding: NonNullable<CharacterSpec["holding"]>, cell = { w: 150, h: 260 }): readonly Cell[] {
  return heldPoses.flatMap((name, i) =>
    poseTurns.map((turn, t) => ({
      x: t * cell.w,
      y: i * cell.h,
      ...cell,
      strokes: drawCharacter(
        { ...sheetBase, holding, pose: { name, joints: {} }, view: { turn, tilt: 0, lean: 0 } },
        { w: cell.w - 10, h: cell.h - 10 },
      ),
    })),
  )
}
