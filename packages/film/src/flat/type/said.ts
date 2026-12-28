import type { ResolvedFace, ResolvedRun } from "@airdesign/doom"
import type { Typeface } from "../type-pieces.js"
import { lineAt, linesIn, rowsFor, unbroken } from "./broken.js"
import { cutsOf, type Letter, wordStarts, type Written } from "./letters.js"
import { leftOver } from "./respaced.js"
import { pairedWords } from "./same.js"

type Word = {
  readonly text: string
  readonly start: number
  readonly like: number
  readonly nth: number
  readonly line: number
  readonly run: ResolvedRun
}

export function wordsIn(letters: readonly Letter[]): readonly Letter[][] {
  const words: Letter[][] = []
  for (const letter of letters) (words[letter.word] ??= []).push(letter)
  return Array.from(words, (word) => word ?? [])
}

export const wordText = (letters: readonly Letter[]) =>
  letters
    .map(({ text }) => text)
    .join("")
    .trimEnd()

const cutWords = (text: string, isBroken: boolean) => {
  const starts = wordStarts(text)
  return starts.map((start, at) => ({
    start,
    text: text.slice(at === 0 && !isBroken ? 0 : start, starts[at + 1] ?? text.length),
  }))
}

const pictured = /\p{Emoji_Presentation}|\p{Regional_Indicator}|\uFE0F/u
const signs = new Intl.Segmenter(undefined, { granularity: "grapheme" })

type Kind = { readonly face: ResolvedFace; readonly colored: boolean }
type Piece = { readonly from: number; readonly text: string; readonly run: ResolvedRun }

function piecesOf({ letters }: Written, { shaped, paint }: Typeface) {
  const held = new Map<string, Kind>()
  for (const { run, glyphs } of letters) {
    const { face } = run
    if (face === undefined || held.has(face.family)) continue
    held.set(face.family, { face, colored: glyphs.some(({ id }) => paint(face, id) !== undefined) })
  }
  const kinds = [...held.values()]
  const swapped = new Map<ResolvedRun, Map<ResolvedFace, ResolvedRun>>()
  const draws = (face: ResolvedFace, sign: string) => shaped(face, 1, sign).glyphs.every(({ id }) => id !== 0)

  function runFor(usual: ResolvedRun, sign: string): ResolvedRun | undefined {
    const isPictured = pictured.test(sign)
    const isUsual = ({ face }: Kind) => face.family === usual.face?.family
    const able = kinds
      .toSorted(
        (one, other) =>
          Number(one.colored !== isPictured) - Number(other.colored !== isPictured) ||
          Number(isUsual(other)) - Number(isUsual(one)),
      )
      .find(({ face }) => draws(face, sign))
    if (able === undefined) return undefined
    if (isUsual(able)) return usual
    const runs = swapped.get(usual) ?? new Map<ResolvedFace, ResolvedRun>()
    const run = runs.get(able.face) ?? { ...usual, face: able.face }
    swapped.set(usual, runs.set(able.face, run))
    return run
  }

  return function pieces(usual: ResolvedRun, text: string): readonly Piece[] {
    if (kinds.length < 2) return [{ from: 0, text, run: usual }]
    const found: Piece[] = []
    for (const { segment, index } of signs.segment(text)) {
      const last = found.at(-1)
      const run = runFor(usual, segment) ?? last?.run ?? usual
      if (last?.run === run) found[found.length - 1] = { ...last, text: last.text + segment }
      else found.push({ from: index, text: segment, run })
    }
    return found
  }
}

function placedWords(written: Written, text: string, typeface: Typeface): readonly Word[] {
  const old = wordsIn(written.letters)
  const isBroken = linesIn(text).length > 1
  const words = cutWords(unbroken(text), isBroken)
  const { same, changed } = pairedWords(
    old.map(wordText),
    words.map((word) => word.text.trimEnd().trimStart()),
  )
  const from = new Map([...same, ...changed].map(([before, after]) => [after, old[before]?.[0]]))
  const pieces = piecesOf(written, typeface)
  let like = written.letters[0]!
  return words.flatMap((word, nth) => {
    like = from.get(nth) ?? like
    const { start, run } = like
    const line = isBroken ? lineAt(text, word.start) : like.line
    return pieces(run, word.text).map((piece) => ({
      text: piece.text,
      start: word.start + piece.from,
      like: start,
      line,
      nth,
      run: piece.run,
    }))
  })
}

export function saidAs(written: Written, text: string, typeface: Typeface, high = 0): Written {
  if (written.letters.length === 0 || text === written.text) return written
  const lines = linesIn(text)
  const rows = lines.length > 1 ? rowsFor(written.rows, lines.length, high) : written.rows
  const { shaped } = typeface
  const words = placedWords(written, text, typeface)
  const letters: Letter[] = []
  for (const [line, row] of rows.entries()) {
    const own = words.filter((word) => word.line === line)
    const placed: Letter[] = []
    let x = 0
    for (let at = 0; at < own.length;) {
      const { run, start } = own[at]!
      const group = own.slice(at).findIndex((word) => word.run !== run)
      const taken = own.slice(at, group < 0 ? undefined : at + group)
      at += taken.length
      const last = at >= own.length
      const said = taken.map((word) => word.text).join("")
      const part = last ? said.trimEnd() : said
      if (run.face === undefined) continue
      const { glyphs, wide } = shaped(run.face, run.size, part, run.tracking, run.figures)
      const starts = taken.map((word) => word.start - start)
      const cuts = cutsOf(
        part,
        glyphs.map(({ id, x: across, y, cluster, advance }) => ({ id, cluster, x: across, advance, dx: 0, dy: -y })),
      )
      for (const cut of cuts) {
        const low = Math.min(...cut.glyphs.map((glyph) => glyph.x))
        const high = Math.max(...cut.glyphs.map((glyph) => glyph.x + glyph.advance))
        const nth = Math.max(
          0,
          starts.findLastIndex((from) => from <= cut.from),
        )
        placed.push({
          text: cut.text,
          start: taken[nth]!.like,
          at: start + cut.from,
          line,
          word: taken[nth]!.nth,
          run,
          x: x + low,
          wide: high - low,
          glyphs: cut.glyphs.map((glyph) => ({ id: glyph.id, x: x + glyph.x, y: row.baseline - glyph.dy })),
        })
      }
      x += wide
    }
    const from = row.x + leftOver(row, row.wide - x)
    for (const letter of placed)
      letters.push({
        ...letter,
        x: letter.x + from,
        glyphs: letter.glyphs.map((glyph) => ({ ...glyph, x: glyph.x + from })),
      })
  }
  return { letters, rows, text }
}
