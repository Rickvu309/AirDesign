import type { ResolvedFace, ResolvedRun } from "@airdesign/doom"
import type { Typeface } from "../type-pieces.js"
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

const cutWords = (text: string) => {
  const starts = wordStarts(text)
  return starts.map((start, at) => ({ start, text: text.slice(at === 0 ? 0 : start, starts[at + 1] ?? text.length) }))
}

const pictured = /\p{Emoji_Presentation}|\p{Regional_Indicator}|\uFE0F/u

function runsIn({ letters }: Written, { shaped, paint }: Typeface) {
  const held = new Map<string, { readonly run: ResolvedRun; readonly face: ResolvedFace; readonly colored: boolean }>()
  for (const { run, glyphs } of letters) {
    const { face } = run
    if (face === undefined || held.has(face.family)) continue
    held.set(face.family, { run, face, colored: glyphs.some(({ id }) => paint(face, id) !== undefined) })
  }
  const kinds = [...held.values()]
  const draws = (face: ResolvedFace, text: string) => shaped(face, 1, text).glyphs.every(({ id }) => id !== 0)
  return function runFor(usual: ResolvedRun, text: string): ResolvedRun {
    if (kinds.length < 2) return usual
    const wanted = pictured.test(text)
    const own = kinds.filter(({ face }) => face.family === usual.face?.family)
    const able = [...own, ...kinds]
      .toSorted((one, other) => Number(one.colored !== wanted) - Number(other.colored !== wanted))
      .find(({ face }) => draws(face, text))
    return able === undefined || able.face.family === usual.face?.family ? usual : { ...usual, face: able.face }
  }
}

function placedWords(written: Written, text: string, typeface: Typeface): readonly Word[] {
  const old = wordsIn(written.letters)
  const words = cutWords(text)
  const { same, changed } = pairedWords(
    old.map(wordText),
    words.map((word) => word.text.trimEnd().trimStart()),
  )
  const from = new Map([...same, ...changed].map(([before, after]) => [after, old[before]?.[0]]))
  const runFor = runsIn(written, typeface)
  let like = written.letters[0]!
  return words.flatMap((word, nth) => {
    like = from.get(nth) ?? like
    const body = word.text.trimEnd()
    const gap = word.text.slice(body.length)
    const placed = { nth, like: like.start, line: like.line }
    const run = runFor(like.run, body.trimStart())
    const between = runFor(like.run, gap)
    if (gap === "" || run.face?.family === between.face?.family) return [{ ...word, ...placed, run }]
    return [
      { ...placed, text: body, start: word.start, run },
      { ...placed, text: gap, start: word.start + body.length, run: between },
    ]
  })
}

export function saidAs(written: Written, text: string, typeface: Typeface): Written {
  if (written.letters.length === 0 || text === written.text) return written
  const { rows } = written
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
