import type { ResolvedRun } from "@airdesign/doom"
import type { Typeface } from "../type-pieces.js"
import { cutsOf, type Letter, wordStarts, type Written } from "./letters.js"
import { leftOver } from "./respaced.js"
import { pairedWords } from "./same.js"

type Word = {
  readonly text: string
  readonly start: number
  readonly like: number
  readonly line: number
  readonly run: ResolvedRun
}

const spaces = /\s+$/u

export function wordsIn(letters: readonly Letter[]): readonly Letter[][] {
  const words: Letter[][] = []
  for (const letter of letters) (words[letter.word] ??= []).push(letter)
  return Array.from(words, (word) => word ?? [])
}

export const wordText = (letters: readonly Letter[]) =>
  letters
    .map(({ text }) => text)
    .join("")
    .replace(spaces, "")

const cutWords = (text: string) => {
  const starts = wordStarts(text)
  return starts.map((start, at) => ({ start, text: text.slice(at === 0 ? 0 : start, starts[at + 1] ?? text.length) }))
}

function placedWords(written: Written, text: string): readonly Word[] {
  const old = wordsIn(written.letters)
  const words = cutWords(text)
  const { same, changed } = pairedWords(
    old.map(wordText),
    words.map((word) => word.text.replace(spaces, "").trimStart()),
  )
  const from = new Map([...same, ...changed].map(([before, after]) => [after, old[before]?.[0]]))
  let like = written.letters[0]!
  return words.map((word, at) => {
    like = from.get(at) ?? like
    return { ...word, like: like.start, line: like.line, run: like.run }
  })
}

export function saidAs(written: Written, text: string, { shaped }: Typeface): Written {
  if (written.letters.length === 0 || text === written.text) return written
  const { rows } = written
  const words = placedWords(written, text)
  const letters: Letter[] = []
  for (const [line, row] of rows.entries()) {
    const own = words.flatMap((word, at) => (word.line === line ? [{ ...word, at }] : []))
    const placed: Letter[] = []
    let x = 0
    for (let at = 0; at < own.length;) {
      const { run, start } = own[at]!
      const group = own.slice(at).findIndex((word) => word.run !== run)
      const taken = own.slice(at, group < 0 ? undefined : at + group)
      at += taken.length
      const last = at >= own.length
      const said = taken.map((word) => word.text).join("")
      const part = last ? said.replace(spaces, "") : said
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
          word: taken[nth]!.at,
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
