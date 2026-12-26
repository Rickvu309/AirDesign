import type { Resolved, ResolvedLine, ResolvedRun } from "@airdesign/doom"
import type { PlacedGlyph } from "../type-pieces.js"

type ResolvedText = NonNullable<Resolved["text"]>

export type Letter = {
  readonly text: string
  readonly start: number
  readonly at: number
  readonly line: number
  readonly word: number
  readonly run: ResolvedRun
  readonly glyphs: readonly PlacedGlyph[]
  readonly x: number
  readonly wide: number
}

export type Row = {
  readonly x: number
  readonly wide: number
  readonly y: number
  readonly high: number
  readonly baseline: number
  readonly size: number
  readonly align: ResolvedLine["align"]
  readonly back: boolean
}

export type Written = { readonly letters: readonly Letter[]; readonly rows: readonly Row[]; readonly text: string }

export function grouped<Each>(
  all: readonly Each[],
  keyOf: (each: Each) => number,
): ReadonlyMap<number, readonly Each[]> {
  const groups = new Map<number, Each[]>()
  for (const each of all) groups.set(keyOf(each), [...(groups.get(keyOf(each)) ?? []), each])
  return groups
}

const joined =
  /\p{Script=Arabic}|\p{Script=Syriac}|\p{Script=Nko}|\p{Script=Mongolian}|\p{Script=Mandaic}|\p{Script=Adlam}/u
const unspaced =
  /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Thai}|\p{Script=Lao}|\p{Script=Khmer}|\p{Script=Myanmar}/u
const cutter = new Intl.Segmenter(undefined, { granularity: "word" })
const seen = new Intl.Segmenter()

export function wordStarts(text: string): readonly number[] {
  const starts: number[] = []
  let before = " "
  for (const { segment, index, isWordLike } of cutter.segment(text)) {
    if (segment.trim() !== "") {
      const apart = before.trim() === ""
      const begins = isWordLike === true && (unspaced.test(segment) || unspaced.test(before))
      if (apart || begins) starts.push(index)
    }
    before = segment
  }
  return starts
}

export const inkLeft = ({ align, x, w, ink }: Pick<ResolvedLine, "align" | "x" | "w" | "ink">) =>
  align === "center" ? x + (w - ink) / 2 : align === "right" ? x + w - ink : x

type Glyphs = NonNullable<ResolvedRun["glyphs"]>
type Cut = { readonly text: string; readonly from: number; readonly glyphs: Glyphs }

export function cutsOf(text: string, glyphs: Glyphs): readonly Cut[] {
  const own = grouped(glyphs, ({ cluster }) => cluster)
  const starts = [...own.keys()].toSorted((one, other) => one - other)
  const edges = new Set(Array.from(seen.segment(text), ({ index }) => index))
  const cuts: { text: string; from: number; glyphs: Glyphs[number][] }[] = []
  for (const [at, from] of starts.entries()) {
    const part = text.slice(from, starts[at + 1] ?? text.length)
    const last = cuts.at(-1)
    const holds = last !== undefined && (!edges.has(from) || (joined.test(part) && joined.test(last.text.slice(-1))))
    if (holds) {
      last.text += part
      last.glyphs.push(...own.get(from)!)
    } else cuts.push({ text: part, from, glyphs: [...own.get(from)!] })
  }
  return cuts
}

function writtenOf({ lines }: ResolvedText): Written {
  const letters: Letter[] = []
  const rows: Row[] = []
  let words = 0
  let text = ""
  for (const [at, line] of lines.entries()) {
    const left = inkLeft(line)
    const baseline = line.y + (line.baseline ?? line.h * 0.75)
    rows.push({
      x: line.x,
      wide: line.w,
      y: line.y,
      high: line.h,
      baseline,
      size: Math.max(1, ...line.runs.map(({ size }) => size)),
      align: line.align,
      back: line.direction === "rtl",
    })
    const place = (
      run: ResolvedRun,
      word: number,
      start: number,
      from: number,
      { text: part, glyphs }: Cut,
    ): Letter => {
      const [low, high] = [
        Math.min(...glyphs.map(({ x }) => x)),
        Math.max(...glyphs.map(({ x, advance }) => x + advance)),
      ]
      return {
        text: part,
        start,
        at: start,
        line: at,
        word,
        run,
        x: from + low,
        wide: high - low,
        glyphs: glyphs.map(({ id, x, dx, dy }) => ({ id, x: from + x + dx, y: baseline - dy })),
      }
    }
    const { label } = line
    if (label !== undefined)
      for (const cut of cutsOf(label.run.display ?? label.run.text, label.run.glyphs ?? []))
        letters.push(place(label.run, words, -1, label.x, cut))
    const own = line.runs.map(({ display, text: said }) => display ?? said).join("")
    const starts = wordStarts(own)
    let before = 0
    for (const run of line.runs) {
      const said = run.display ?? run.text
      for (const cut of cutsOf(said, run.glyphs ?? [])) {
        const from = before + cut.from
        const nth = Math.max(
          0,
          starts.findLastIndex((start) => start <= from),
        )
        letters.push(place(run, words + nth, line.start + from, left, cut))
      }
      before += said.length
    }
    words += Math.max(1, starts.length)
    text += (text === "" || /\s$/u.test(text) ? "" : " ") + own
  }
  return { letters, rows, text }
}

const kept = new WeakMap<ResolvedText, Written>()

export function writtenIn(text: ResolvedText): Written {
  const found = kept.get(text) ?? writtenOf(text)
  kept.set(text, found)
  return found
}
