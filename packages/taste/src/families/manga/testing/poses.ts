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
          with: "none",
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

export const actTurns = [-45, 0, 45, 90] as const
export const actRows: readonly Partial<CharacterSpec>[] = [
  { pose: { name: "ride", joints: {} }, with: "bicycle", expression: "determined" },
  { pose: { name: "ride", joints: {} }, with: "scooter", expression: "smile" },
  { pose: { name: "ride", joints: {} }, with: "motorbike", expression: "determined" },
  { pose: { name: "push", joints: {} }, expression: "smile" },
  { pose: { name: "fallOff", joints: {} }, expression: "surprised" },
  { pose: { name: "sitOn", joints: {} }, with: "chair" },
  { pose: { name: "sitOn", joints: {} }, with: "bench", expression: "smile" },
  { pose: { name: "sitOn", joints: {} }, with: "step", expression: "sad" },
  { pose: { name: "carry", joints: {} } },
  { pose: { name: "shoulderBag", joints: {} }, expression: "smile" },
  { pose: { name: "piggyback", joints: {} }, expression: "laugh" },
  { pose: { name: "hug", joints: {} }, expression: "cry" },
  { pose: { name: "holdHands", joints: {} }, expression: "smile" },
  { pose: { name: "bowDeep", joints: {} } },
  { pose: { name: "bowFolded", joints: {} } },
  { pose: { name: "confess", joints: {} }, expression: "embarrassed" },
  { pose: { name: "confessLetter", joints: {} }, expression: "embarrassed" },
  { pose: { name: "kneel", joints: {} } },
  { pose: { name: "reachOut", joints: {} }, expression: "determined" },
  { pose: { name: "clash", joints: {} }, with: "katana", expression: "angry" },
  { pose: { name: "clash", joints: {} }, with: "sword", expression: "determined" },
  { pose: { name: "parry", joints: {} }, with: "katana", expression: "determined" },
  { pose: { name: "lunge", joints: {} }, with: "sword", expression: "angry" },
]

export function actCells(rows: readonly Partial<CharacterSpec>[], cell = { w: 260, h: 300 }): readonly Cell[] {
  return rows.flatMap((row, i) =>
    actTurns.map((turn, t) => ({
      x: t * cell.w,
      y: i * cell.h,
      ...cell,
      strokes: drawCharacter(
        { ...sheetBase, ...row, view: { turn, tilt: 0, lean: 0 } },
        { w: cell.w - 10, h: cell.h - 10 },
      ),
    })),
  )
}

export const fightTurns = [-45, 0, 90] as const
export const fightRows: readonly Partial<CharacterSpec>[] = [
  { pose: { name: "swordReady", joints: {} }, holding: { right: "katana" } },
  { pose: { name: "cut", joints: {} } },
  { pose: { name: "slash", joints: {} } },
  { pose: { name: "lunge", joints: {} }, with: "none", holding: { right: "katana" } },
  { pose: { name: "clash", joints: {} }, with: "katana" },
  { pose: { name: "guard", joints: {} } },
  { pose: { name: "jump", joints: {} } },
  { pose: { name: "kick", joints: {} } },
]

export function fightCells(outfit: OutfitName, cell = { w: 300, h: 360 }): readonly Cell[] {
  const rows = fightRows
  return rows.flatMap((row, i) =>
    fightTurns.map((turn, t) => ({
      x: t * cell.w,
      y: i * cell.h,
      ...cell,
      strokes: drawCharacter(
        {
          ...sheetBase,
          look: { ...sheetBase.look, build: "adult", outfit, hair: "short", eyes: "sharp" },
          expression: "angry",
          ...row,
          view: { turn, tilt: 0, lean: 0 },
        },
        { w: cell.w - 10, h: cell.h - 10 },
      ),
    })),
  )
}
