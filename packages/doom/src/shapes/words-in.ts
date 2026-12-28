import type { LayerIn, Para, Text } from "../model/index.js"
import { sameValue } from "../model/index.js"

type Breaks = NonNullable<LayerIn["breaks"]>

const together = /[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/

function seam(chars: string, from: number, to: number): boolean {
  const [before = "", after = ""] = [chars[from - 1], chars[to]]
  return (
    (together.test(before) && together.test(after)) ||
    (/[-\u2013\u2014/]/.test(before) && /\S/.test(chars[from - 2] ?? ""))
  )
}

type Run = { readonly from: number; readonly to: number; readonly at: number }

function runsIn(chars: string) {
  const [runs, seams]: [Run[], number[]] = [[], []]
  let [at, spaced] = [0, true]
  for (const { 0: found, index } of chars.matchAll(/\s+|\S/gu)) {
    const space = /\s/.test(found)
    if (space) runs.push({ from: index, to: index + found.length, at })
    else {
      if (!spaced && seam(chars, index, index)) seams.push(at)
      at += 1
    }
    spaced = space
  }
  return { runs, seams, of: at }
}

export function sameWords(one: string, other: string): boolean {
  const bare = (chars: string) => chars.replace(/\s+/g, "")
  if (one === other) return true
  if (bare(one) !== bare(other)) return false
  const [here, there] = [one, other].map((chars) => {
    const { runs, of } = runsIn(chars)
    return new Map(runs.filter(({ at }) => at > 0 && at < of).map(({ from, to, at }) => [at, { chars, from, to }]))
  })
  return [...here!, ...there!].every(
    ([at, { chars, from, to }]) =>
      (here!.has(at) && there!.has(at)) || (chars.slice(from, to).includes("\n") && seam(chars, from, to)),
  )
}

export function breaksIn(chars: string): Breaks {
  const { runs, of } = runsIn(chars)
  return {
    of,
    at: runs.flatMap(({ from, to, at }) =>
      chars
        .slice(from, to)
        .split("\n")
        .slice(1)
        .map(() => at),
    ),
  }
}

function fitted(chars: string, { of, at }: Breaks): readonly number[] {
  const { runs, seams, of: now } = runsIn(chars)
  if (of === 0) return []
  const places = [...new Set([...runs.map((run) => run.at), ...seams])].filter((place) => place > 0 && place < now)
  if (of === now && at.every((place) => place === 0 || place === now || places.includes(place))) return at
  if (places.length === 0) return []
  const nearest = at.map((place) => {
    const wanted = (place / of) * now
    return places.reduce((kept, each) => (Math.abs(each - wanted) < Math.abs(kept - wanted) ? each : kept))
  })
  return [...new Set(nearest)].toSorted((one, other) => one - other)
}

function parasOf({ chars, paras }: Text, wanted: readonly number[]): Text["paras"] {
  const held = breaksIn(chars).at
  const [first = {}] = paras
  const lines = wanted.map((place, line) => {
    const nth = line - wanted.indexOf(place) + 1
    return held.filter((each) => each < place).length + Math.min(nth, held.filter((each) => each === place).length)
  })
  return [0, ...lines].map((line) => paras[line] ?? first)
}

function brokenAt(text: Text, breaks: Breaks | undefined): Text {
  if (breaks === undefined || sameValue(breaksIn(text.chars), breaks)) return text
  const wanted = fitted(text.chars, breaks)
  const lines = (at: number) => "\n".repeat(wanted.filter((each) => each === at).length)
  const ends = new Map<number, number>([[0, 0]])
  let [out, at] = ["", 0]
  let broken = false
  for (const { 0: found, index } of text.chars.matchAll(/\s+|\S/gu)) {
    const space = /\s/.test(found)
    if (space) {
      const close = seam(text.chars, index, index + found.length)
      out += lines(at) || (found.includes("\n") ? (close ? "" : " ") : found)
    } else {
      out += `${broken ? "" : lines(at)}${found}`
      at += 1
    }
    broken = space
    for (let end = index + 1; end <= index + found.length; end += 1) ends.set(end, out.length)
  }
  if (!broken) out += lines(at)
  const spans = text.spans
    .map((span) => ({ ...span, end: span.end >= text.chars.length ? out.length : (ends.get(span.end) ?? out.length) }))
    .filter(({ end }, place, all) => end > (all[place - 1]?.end ?? 0))
  return { ...text, chars: out, spans, paras: parasOf(text, wanted) }
}

export function wordsIn(text: Text, { align, resize, lineHeight, breaks }: LayerIn): Text {
  const broken = brokenAt(text, breaks)
  const para = { ...(align === undefined ? {} : { align }), ...(lineHeight === undefined ? {} : { lineHeight }) }
  return {
    ...broken,
    ...(resize === undefined ? {} : { resize }),
    paras: broken.paras.map((each) => ({ ...each, ...para })),
  }
}

type Letter = { readonly size: number | undefined; readonly look: object }

export function lettersOf({ chars, spans }: Text): readonly Letter[] {
  let at = 0
  return [...chars.matchAll(/\S/gu)].map(({ index }) => {
    while (at < spans.length - 1 && spans[at]!.end <= index) at += 1
    const { end: _end, size, tracking: _tracking, ...look } = spans[at] ?? { end: 0 }
    return { size, look }
  })
}

export const paraLook = ({ align: _align, lineHeight: _lineHeight, ...look }: Para): object => look
