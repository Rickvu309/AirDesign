import * as doom from "@airdesign/doom"
import { reworded } from "./film-words"

type Look = doom.TextRun["look"]
type Split = {
  readonly letters: readonly string[]
  readonly gaps: readonly string[]
  readonly looks: readonly Look[]
  readonly between: readonly (Look | undefined)[]
}

const mostCompared = 4_000_000
const unspaced = /[\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/
const linesIn = (chars: string) => chars.split("\n").length - 1

function split(text: doom.Text): Split {
  const runs = doom.textRuns(text)
  const [letters, looks, gaps, between]: [string[], Look[], string[], (Look | undefined)[]] = [
    [],
    [],
    [""],
    [undefined],
  ]
  let at = 0
  for (const { 0: found, index } of text.chars.matchAll(/\s+|\S/gu)) {
    while (at < runs.length - 1 && runs[at]!.end <= index) at += 1
    const { look } = runs[at]!
    if (/\s/.test(found)) {
      gaps[gaps.length - 1] = found
      between[between.length - 1] = look
      continue
    }
    letters.push(found)
    looks.push(look)
    gaps.push("")
    between.push(undefined)
  }
  return { letters, gaps, looks, between }
}

function comesFrom(was: readonly string[], now: readonly string[]): readonly (number | undefined)[] {
  const from: (number | undefined)[] = now.map(() => undefined)
  const most = Math.min(was.length, now.length)
  let head = 0
  while (head < most && was[head] === now[head]) from[head] = head++
  let tail = 0
  while (tail < most - head && was.at(-1 - tail) === now.at(-1 - tail)) {
    tail += 1
    from[now.length - tail] = was.length - tail
  }
  const [down, across] = [now.length - tail - head, was.length - tail - head]
  if (down * across > mostCompared) return from
  const wide = across + 1
  const alike = new Uint32Array((down + 1) * wide)
  for (let i = down - 1; i >= 0; i -= 1)
    for (let j = across - 1; j >= 0; j -= 1)
      alike[i * wide + j] =
        now[head + i] === was[head + j]
          ? alike[(i + 1) * wide + j + 1]! + 1
          : Math.max(alike[(i + 1) * wide + j]!, alike[i * wide + j + 1]!)
  for (let [i, j] = [0, 0]; i < down && j < across;) {
    if (now[head + i] === was[head + j]) from[head + i++] = head + j++
    else if (alike[(i + 1) * wide + j]! >= alike[i * wide + j + 1]!) i += 1
    else j += 1
  }
  return from
}

const sizeless = ({ size: _size, tracking: _tracking, ...look }: Look): Look => look
const sizeOf = ({ size, tracking }: Look): Look => ({
  ...(size === undefined ? {} : { size }),
  ...(tracking === undefined ? {} : { tracking }),
})
const tidy = (value: number) => Math.round(value * 1000) / 1000
const sizeBack = ({ size, tracking }: Look, by: number): Look => ({
  ...(size === undefined ? {} : { size: tidy(size / by) }),
  ...(tracking === undefined ? {} : { tracking: tidy(tracking / by) }),
})

type Aligned = {
  readonly own: doom.Text
  readonly now: doom.Text
  readonly base: Split
  readonly before: Split
  readonly after: Split
  readonly from: readonly (number | undefined)[]
  readonly onward: readonly number[]
}

function gapOf({ base, before, after, from, onward }: Aligned, at: number, passed: number): number | undefined {
  const left = at === 0 ? -1 : from[at - 1]
  const right = at === from.length ? before.letters.length : from[at]
  if (left !== undefined && right === left + 1) return right
  if (!after.gaps[at]!.includes("\n")) return undefined
  const until = onward[at]!
  const found = before.gaps.findIndex(
    (gap, each) => each > passed && each <= until && gap.includes("\n") && base.gaps[each] !== "",
  )
  return found === -1 ? undefined : found
}

function gapsBack(aligned: Aligned): { readonly gaps: readonly string[]; readonly paras: readonly doom.Para[] } {
  const { own, now, base, before, after, from } = aligned
  const lines = [0]
  for (const gap of base.gaps) lines.push(lines.at(-1)! + linesIn(gap))
  const paras: doom.Para[] = [own.paras[0] ?? {}]
  let [passed, line] = [-1, 0]
  const gaps = after.gaps.map((gap, at) => {
    line += linesIn(gap)
    const met = gapOf(aligned, at, passed)
    passed = Math.max(passed, met ?? -1, at === 0 ? -1 : (from[at - 1] ?? -1))
    const listed = now.paras[line]?.list !== undefined
    if (met !== undefined) {
      const was = before.gaps[met]!
      const broken = gap !== "" && was !== "" && (gap + was).includes("\n")
      if (gap === was || (broken && !(listed && linesIn(gap) > linesIn(was)))) {
        for (let each = 1; each <= linesIn(base.gaps[met]!); each += 1) paras.push(own.paras[lines[met]! + each] ?? {})
        return base.gaps[met]!
      }
    }
    if (!gap.includes("\n")) return gap
    if (listed) {
      for (let each = 0; each < linesIn(gap); each += 1) paras.push({ ...paras.at(-1) })
      return gap
    }
    const beside = [after.letters[at - 1], after.letters[at]]
    return beside.every((letter) => letter !== undefined && !unspaced.test(letter)) ? " " : ""
  })
  return { gaps, paras }
}

export function wordsBack(own: doom.Text, was: doom.Text, now: doom.Text, by: number): doom.Text {
  const [base, before, after] = [split(own), split(was), split(now)]
  const alike =
    was.chars === now.chars &&
    after.looks.every((look, at) => doom.sameValue(sizeless(look), sizeless(before.looks[at] ?? {})))
  if (alike) return own
  if (base.letters.length !== before.letters.length) return reworded(own, now.chars)
  const from = comesFrom(before.letters, after.letters)
  const onward = [...from, before.letters.length].map((each) => each ?? -1)
  for (let at = onward.length - 2; at >= 0; at -= 1) if (onward[at] === -1) onward[at] = onward[at + 1]!
  const { gaps, paras } = gapsBack({ own, now, base, before, after, from, onward })
  const runs: doom.TextRun[] = []
  let chars = ""
  const add = (more: string, look: Look) => {
    runs.push({ start: chars.length, end: chars.length + more.length, look })
    chars += more
  }
  let size: Look | undefined
  for (const [at, letter] of after.letters.entries()) {
    const look = after.looks[at]!
    const held = base.looks[from[at] ?? (size === undefined ? onward[at]! : -1)]
    const next: Look = held === undefined ? (size ?? sizeBack(look, by)) : sizeOf(held)
    add(gaps[at]!, { ...sizeless(after.between[at] ?? look), ...(size ?? next) })
    add(letter, { ...sizeless(look), ...next })
    size = next
  }
  add(gaps.at(-1)!, { ...sizeless(after.between.at(-1) ?? {}), ...size })
  return { ...own, chars, spans: doom.runSpans(runs), paras: paras.slice(0, linesIn(chars) + 1) }
}
