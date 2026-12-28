import { clamp, fract } from "../../pose/numbers.js"
import type { Area } from "../type-pieces.js"
import { grouped, type Letter, type Row } from "./letters.js"

const marker = { over: 0.82, under: 0.24, aside: 0.09 }
const caret = { over: 0.8, under: 0.2, wide: 0.075, after: 0.03, blink: 2 }
const thick = 0.055
const lines = { underline: 0.13, strike: -0.27 }

const spread = (letters: readonly Letter[]) => {
  const inked = letters.filter(({ text }) => text.trim() !== "")
  const left = Math.min(...inked.map(({ x }) => x))
  return { left, wide: Math.max(...inked.map(({ x, wide }) => x + wide)) - left, any: inked.length > 0 }
}

export function marksBehind(letters: readonly Letter[], rows: readonly Row[], share: number): readonly Area[] {
  const own = [...grouped(letters, ({ line }) => line)].flatMap(([line, on]) => {
    const { left, wide, any } = spread(on)
    if (!any) return []
    const size = Math.max(...on.map(({ run }) => run.size))
    const aside = marker.aside * size
    return [{ row: rows[line]!, size, left: left - aside, wide: wide + 2 * aside }]
  })
  let left = clamp(share) * own.reduce((sum, { wide }) => sum + wide, 0)
  return own.flatMap(({ row, size, left: from, wide }) => {
    const w = Math.min(left, wide)
    left -= w
    if (w <= 0) return []
    return [
      {
        x: row.back ? from + wide - w : from,
        y: row.baseline - marker.over * size,
        w,
        h: (marker.over + marker.under) * size,
      },
    ]
  })
}

export const toggles = caret.blink / 2
export const caretShows = (rested: number): boolean => fract(rested / caret.blink) < 0.5

export function caretAfter({ x, wide, line, run: { size } }: Letter, rows: readonly Row[], before: boolean): Area {
  const { baseline, back } = rows[line]!
  const w = caret.wide * size
  const right = before === back
  return {
    x: right ? x + wide + caret.after * size : x - caret.after * size - w,
    y: baseline - caret.over * size,
    w,
    h: (caret.over + caret.under) * size,
  }
}

export function linesUnder(letters: readonly Letter[], baseline: number): readonly Area[] {
  const { run, x } = letters[0]!
  const under = run.underline || run.link !== undefined
  if (!under && !run.strike) return []
  const last = letters.at(-1)!
  const left = Math.min(x, last.x)
  const w = Math.max(x + letters[0]!.wide, last.x + last.wide) - left
  const h = Math.max(1, thick * run.size)
  const bar = (down: number) => ({ x: left, y: baseline + down * run.size - h / 2, w, h })
  return [...(under ? [bar(lines.underline)] : []), ...(run.strike ? [bar(lines.strike)] : [])]
}
