import { sameValue } from "./changing-writes.js"
import { graphemes } from "./graphemes.js"
import { textFromMarkdown } from "./markdown.js"
import type { Color, Px } from "./paint.js"
import type { Para, Span, Text, TextStyleName } from "./text.js"

export type TextPatch = {
  readonly size?: Px
  readonly font?: string
  readonly bold?: boolean
  readonly italic?: boolean
  readonly underline?: boolean
  readonly strike?: boolean
  readonly color?: Color
  readonly tracking?: Px
  readonly case?: "none" | "upper" | "lower" | "title"
}

export type TextRun = { readonly start: number; readonly end: number; readonly look: Omit<Span, "end"> }

export function textRuns(text: Pick<Text, "chars" | "spans">): readonly TextRun[] {
  if (text.chars.length === 0) return []
  if (text.spans.length === 0) return [{ start: 0, end: text.chars.length, look: {} }]
  let start = 0
  return text.spans.map((span) => {
    const { end, ...look } = span
    const run = { start, end, look }
    start = end
    return run
  })
}

export function runSpans(runs: readonly TextRun[]): Span[] {
  const merged: TextRun[] = []
  for (const run of runs) {
    if (run.end <= run.start) continue
    const last = merged[merged.length - 1]
    if (last !== undefined && sameValue(last.look, run.look)) merged[merged.length - 1] = { ...last, end: run.end }
    else merged.push(run)
  }
  if (merged.every((run) => Object.keys(run.look).length === 0)) return []
  return merged.map((run) => ({ ...run.look, end: run.end }))
}

function lookBefore(runs: readonly TextRun[], offset: number): TextRun["look"] {
  const found =
    runs.find((run) => run.start < offset && offset <= run.end) ??
    runs.find((run) => run.start <= offset && offset < run.end)
  return found?.look ?? {}
}

export function lookAt(text: Pick<Text, "chars" | "spans">, offset: number): TextRun["look"] {
  return lookBefore(textRuns(text), offset)
}

const breaksIn = (chars: string): number => chars.split("\n").length - 1

export function replaceRange(text: Text, from: number, to: number, insert: string, look?: TextRun["look"]): Text {
  const low = Math.max(0, Math.min(from, to))
  const high = Math.min(text.chars.length, Math.max(from, to))
  const runs = textRuns(text)
  const carried =
    look ?? (low < high ? runs.find((run) => run.start <= low && low < run.end)?.look : lookBefore(runs, low)) ?? {}
  const moved = insert.length - (high - low)
  const next: TextRun[] = [
    ...runs.flatMap((run) => (run.start < low ? [{ ...run, end: Math.min(run.end, low) }] : [])),
    { start: low, end: low + insert.length, look: carried },
    ...runs.flatMap((run) =>
      run.end > high ? [{ ...run, start: Math.max(run.start, high) + moved, end: run.end + moved }] : [],
    ),
  ]
  const chars = text.chars.slice(0, low) + insert + text.chars.slice(high)
  const first = breaksIn(text.chars.slice(0, low))
  const removed = breaksIn(text.chars.slice(low, high))
  const source = text.paras[first] ?? {}
  const paras = [
    ...text.paras.slice(0, first + 1),
    ...Array.from({ length: breaksIn(insert) }, () => ({ ...source })),
    ...text.paras.slice(first + removed + 1),
  ]
  return { ...text, chars, spans: runSpans(next), paras: paras.slice(0, breaksIn(chars) + 1) }
}

function changedRange(before: string, after: string): { readonly from: number; readonly to: number } {
  const old = Array.from(graphemes(before), (part) => part.segment)
  const next = Array.from(graphemes(after), (part) => part.segment)
  let head = 0
  while (head < old.length && head < next.length && old[head] === next[head]) head += 1
  let tail = 0
  const room = Math.min(old.length, next.length) - head
  while (tail < room && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail += 1
  return { from: old.slice(0, head).join("").length, to: before.length - old.slice(old.length - tail).join("").length }
}

const marks = ["bold", "italic", "underline", "strike"] as const

export function wordsWrite(text: Text, markdown: string): Text {
  const made = textFromMarkdown(markdown, text.style)
  const { from, to } = changedRange(text.chars, made.chars)
  const carried = replaceRange(text, from, to, made.chars.slice(from, made.chars.length - (text.chars.length - to)))
  const held = marks.filter((mark) => text.spans.length > 0 && text.spans.every((span) => span[mark] === true))
  const looks = textRuns(carried)
  const said = textRuns(made)
  const runs: TextRun[] = []
  for (let one = 0, two = 0, start = 0; one < looks.length && two < said.length;) {
    const end = Math.min(looks[one]!.end, said[two]!.end)
    const look = looks[one]!.look
    const unsaid = marks.filter((mark) => look[mark] === true && !held.includes(mark))
    runs.push({ start, end, look: { ...without(look, [...unsaid, "link"]), ...said[two]!.look } })
    start = end
    if (looks[one]!.end === end) one += 1
    if (said[two]!.end === end) two += 1
  }
  return {
    ...carried,
    spans: runSpans(runs),
    paras: carried.paras.map((para, at) => {
      const { list: _list, level: _level, startAt: _startAt, ...look } = para
      return { ...look, ...made.paras[at] }
    }),
  }
}

function withSpans(text: Text, change: (span: Span) => Span): Text {
  const length = text.chars.length
  if (length === 0) return text
  const base: readonly Span[] = text.spans.length === 0 ? [{ end: length }] : text.spans
  return { ...text, spans: base.map(change) }
}

function without<Look extends TextRun["look"]>(span: Look, keys: readonly (keyof Span)[]): Look {
  const kept = { ...span }
  for (const key of keys) delete (kept as Record<string, unknown>)[key]
  return kept
}

export function patched<Look extends TextRun["look"]>(look: Look, patch: TextPatch): Look {
  const next = { ...look, ...patch }
  return patch.case === "none" ? without(next as Look, ["case"]) : (next as Look)
}

export function lookWrite(text: Text, patch: TextPatch): Text {
  return withSpans(text, (span) => patched(span, patch))
}

export function withRange(
  text: Text,
  from: number,
  to: number,
  change: (look: TextRun["look"]) => TextRun["look"],
): Text {
  const runs = textRuns(text).flatMap((run): TextRun[] => {
    if (run.end <= from || run.start >= to) return [run]
    return [
      { ...run, end: from },
      { start: Math.max(run.start, from), end: Math.min(run.end, to), look: change(run.look) },
      { ...run, start: to },
    ]
  })
  return { ...text, spans: runSpans(runs) }
}

export function paragraphsTouching(chars: string, from: number, to: number): readonly number[] {
  const first = breaksIn(chars.slice(0, from))
  return Array.from({ length: breaksIn(chars.slice(from, to)) + 1 }, (_, at) => first + at)
}

export function withParagraphs(text: Text, from: number, to: number, change: (para: Para) => Para): Text {
  const touched = new Set(paragraphsTouching(text.chars, from, to))
  return { ...text, paras: text.paras.map((para, at) => (touched.has(at) ? change(para) : para)) }
}

export function placesOf(chars: string, words: string): readonly number[] {
  const places: number[] = []
  for (let at = chars.indexOf(words); at !== -1; at = chars.indexOf(words, at + 1)) places.push(at)
  return places
}

export function paraWrite(text: Text, patch: Para): Text {
  return { ...text, paras: text.paras.map((para) => ({ ...para, ...patch })) }
}

export function styleWrite(text: Text, style: TextStyleName): Text {
  const { fontRole: _fontRole, ...reset } = withSpans(text, (span) =>
    without(span, ["size", "font", "bold", "tracking", "case"]),
  )
  return {
    ...reset,
    style,
    paras: reset.paras.map((para) => {
      const { lineHeight: _lineHeight, ...rest } = para
      return rest
    }),
  }
}
