import { type CharacterSpec, drawCharacter } from "../character.js"
import type { Stroke } from "../ink.js"
import type { View } from "../view.js"
import { colour, frame, page } from "./sheet-art.js"

export type Cell = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly strokes: readonly Stroke[]
}

export const sheetBase: CharacterSpec = {
  look: { build: "teen", hair: "bob", eyes: "round", outfit: "school", hairInk: "black" },
  pose: { name: "stand", joints: {} },
  view: { turn: 0, tilt: 0, lean: 0 },
  shot: "full",
  expression: "neutral",
  gaze: [0, 0],
  marks: [],
  light: 45,
}

export const sheetViews: readonly View[] = [-90, -45, 0, 35, 90, 180].map((turn) => ({ turn, tilt: 0, lean: 0 }))

export const sheetColumns: readonly Partial<CharacterSpec>[] = [
  { pose: { name: "stand", joints: {} }, expression: "neutral" },
  { pose: { name: "walk", joints: {} }, expression: "smile" },
  {
    pose: { name: "run", joints: {} },
    expression: "determined",
    look: { ...sheetBase.look, outfit: "casual", hair: "short" },
  },
  {
    pose: { name: "sit", joints: {} },
    expression: "sad",
    look: { ...sheetBase.look, build: "child", hairInk: "white" },
  },
  {
    pose: { name: "point", joints: {} },
    expression: "angry",
    look: { ...sheetBase.look, build: "adult", eyes: "sharp", hair: "long" },
  },
  { pose: { name: "wave", joints: {} }, expression: "laugh", marks: ["blush"] },
  { shot: "bust", expression: "surprised", marks: ["sweat"] },
  { shot: "face", expression: "worried", gaze: [0.6, 0.2], look: { ...sheetBase.look, eyes: "calm" } },
]

export function sheetCells(
  views: readonly View[] = sheetViews,
  columns: readonly Partial<CharacterSpec>[] = sheetColumns,
  cell = { w: 170, h: 300 },
): readonly Cell[] {
  return views.flatMap((view, row) =>
    columns.map((column, at) => ({
      x: at * cell.w,
      y: row * cell.h,
      ...cell,
      strokes: drawCharacter({ ...sheetBase, ...column, view }, { w: cell.w - 10, h: cell.h - 10 }),
    })),
  )
}

export function sheetSvg(cells: readonly Cell[]): string {
  const w = Math.max(...cells.map((c) => c.x + c.w))
  const h = Math.max(...cells.map((c) => c.y + c.h))
  const body = cells
    .map(
      (c) =>
        `<clipPath id="c${String(c.x)}-${String(c.y)}"><rect x="${String(c.x + 5)}" y="${String(c.y + 5)}" width="${String(c.w - 10)}" height="${String(c.h - 10)}"/></clipPath><g clip-path="url(#c${String(c.x)}-${String(c.y)})"><g transform="translate(${String(c.x + 5)} ${String(c.y + 5)})"><rect x="-5" y="-5" width="${String(c.w)}" height="${String(c.h)}" fill="none" stroke="${frame}"/>` +
        c.strokes
          .map(
            (s) =>
              `<path d="${s.d}" fill="${s.fill === undefined ? "none" : colour[s.fill]}" stroke="${s.stroke === undefined ? "none" : colour[s.stroke]}" stroke-width="${String(s.width ?? 0)}" stroke-linejoin="round" stroke-linecap="round"/>`,
          )
          .join("") +
        "</g></g>",
    )
    .join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}" viewBox="0 0 ${String(w)} ${String(h)}"><rect width="100%" height="100%" fill="${page}"/>${body}</svg>`
}
