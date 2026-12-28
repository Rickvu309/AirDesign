import type { Now, TypeTrack } from "../motion.js"
import type { Area } from "../type-pieces.js"
import type { Letter, Row } from "./letters.js"

export type Unit = { readonly track: TypeTrack; readonly now: Now; readonly letters: readonly number[] }

const blank = ({ text }: Letter) => text.trim() === ""

function keyOf({ by }: TypeTrack, letter: Letter, at: number): number {
  if (by === "letter") return at
  if (by === "word") return letter.word
  return by === "line" ? letter.line : 0
}

export function unitsOf(track: TypeTrack, letters: readonly Letter[], beat: number): readonly Unit[] {
  const { part } = track
  const groups = new Map<number, number[]>()
  let last: number[] | undefined
  for (const [at, letter] of letters.entries()) {
    if (part !== undefined && (letter.start < part.start || letter.start >= part.end)) {
      last = undefined
      continue
    }
    if (blank(letter)) {
      last?.push(at)
      continue
    }
    const key = keyOf(track, letter, at)
    last = groups.get(key) ?? []
    last.push(at)
    groups.set(key, last)
  }
  const found = [...groups]
  const all = (track.by === "line" ? found.toSorted(([one], [other]) => one - other) : found).map(([, own]) => own)
  return all.map((own, at) => ({ track, letters: own, now: track.now(at, all.length, beat) }))
}

export function areaOf(letters: readonly Letter[], rows: readonly Row[]): Area {
  const inked = letters.filter((letter) => !blank(letter))
  const shown = inked.length === 0 ? letters : inked
  const own = shown.map(({ line }) => rows[line]!)
  const [left, top] = [Math.min(...shown.map(({ x }) => x)), Math.min(...own.map(({ y }) => y))]
  return {
    x: left,
    y: top,
    w: Math.max(...shown.map(({ x, wide }) => x + wide)) - left,
    h: Math.max(...own.map(({ y, high }) => y + high)) - top,
  }
}
