import { Vector3 } from "three"
import { halfFilm } from "../leap/plan.js"
import { posterFar } from "./hang.js"

const lens = 60
const filmLens = 65
export const wallAt = -15
export const deep = 2.4
export const nearer = posterFar / (posterFar - wallAt - deep)
const gap = 0.045
const wideFrom = 1.2
const wordless = 1.4

export type Written = { readonly wide: number; readonly over: number; readonly under: number }
type Letter = { readonly char: string; readonly x: number; readonly y: number }

export type Layout = {
  readonly high: number
  readonly cap: number
  readonly letters: readonly Letter[]
  readonly at: readonly [number, number]
  readonly home: Vector3
  readonly left: number
  readonly right: number
  readonly head: number
  readonly sky: number
  readonly tall: number
}

type Stood = {
  readonly letter: number
  readonly size: number
  readonly shape: number
  readonly signed: boolean
}

function halfOf(word: string): number {
  const letters = [...word]
  const middle = Math.ceil(letters.length / 2)
  const spaces = letters.flatMap((char, at) => (char === " " ? [at] : []))
  return spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle
}

const spaced = <Sign extends { readonly char: string; readonly stands: boolean }>(
  row: readonly Sign[],
): readonly Sign[] => row.filter(({ char, stands }, at) => stands || char !== " " || (at > 0 && at < row.length - 1))

export function layoutOf(
  word: string,
  { letter, size, shape, signed }: Stood,
  ratio: number,
  written: (char: string) => Written,
): Layout {
  const wide = (2 * halfFilm * filmLens * (posterFar / nearer)) / lens
  const high = wide / ratio
  const inOne = ratio > wideFrom
  const signs = [...word].map((char, at) => {
    const own = at === letter ? { wide: shape * size + gap, over: 0, under: 0 } : written(char)
    return { ...own, char, stands: at === letter }
  })
  const half = halfOf(word)
  const rows = inOne || signs.length < 4 ? [signs] : [signs.slice(0, half), signs.slice(half)].map(spaced)
  const over = Math.max(0, ...signs.map((sign) => sign.over))
  const under = Math.max(0, ...signs.map((sign) => sign.under))
  const wides = rows.map((row) =>
    row.length === 0 ? wordless : row.reduce((sum, sign) => sum + sign.wide, 0) + gap * (row.length - 1),
  )
  const between = rows.length - 1
  const cap = Math.min(
    (wide * (inOne ? 0.9 : 0.86)) / Math.max(...wides),
    (high * (signed ? 0.68 : 0.76)) / (rows.length + (0.12 + over + under) * between + 0.8 * (over + under)),
  )
  const lead = cap * (1.12 + over + under)
  const rise = (signed ? -high * 0.05 : 0) - ((over - under) / 2) * cap
  const letters: Letter[] = []
  let at: readonly [number, number] = [0, 0]
  for (const [index, row] of rows.entries()) {
    let x = (-wides[index]! * cap) / 2
    const y = rise + (between / 2 - index) * lead
    for (const sign of row) {
      if (sign.stands) at = [x + (sign.wide * cap) / 2, y]
      else letters.push({ char: sign.char, x, y: y - cap / 2 })
      x += (sign.wide + gap) * cap
    }
  }
  const full = Math.max(...wides) * cap
  const foot = rise - (between / 2) * lead - cap / 2
  const head = rise + (between / 2) * lead + cap / 2
  if (signs.length === 0) at = [0, rise]
  else if (letter < 0) at = [0, Math.max(foot + size * cap * 0.3, (size * cap) / 2 - high * 0.455)]
  return {
    high,
    cap,
    letters,
    at,
    home: new Vector3(at[0] * nearer, at[1] * nearer, 0),
    left: -full / 2,
    right: full / 2,
    head,
    sky: head + over * cap,
    tall: size * cap * nearer,
  }
}
