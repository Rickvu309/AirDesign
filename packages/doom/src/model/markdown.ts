import { listNumbers, listStart } from "./list-numbers.js"
import type { Para, Span, Text, TextStyleName } from "./text.js"

type Look = {
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  readonly strike: boolean
  readonly link?: string
}
type Piece = { readonly text: string; readonly look: Look }
type Flag = "bold" | "italic"

const plain: Look = { bold: false, italic: false, underline: false, strike: false }
const listLine = /^( *)([-*+]|\d+\.) +(?! )(.*)$/
const escapable = /[!-/:-@[-`{-~ ]/
const maxLevel = 8

const isSpace = (char: string | undefined) => char !== undefined && /\s/.test(char)
const sameLook = (a: Look, b: Look) =>
  a.bold === b.bold &&
  a.italic === b.italic &&
  a.underline === b.underline &&
  a.strike === b.strike &&
  a.link === b.link

const flagsOf = (count: number): readonly Flag[] =>
  count === 1 ? ["italic"] : count === 2 ? ["bold"] : count === 3 ? ["bold", "italic"] : []

function runAt(source: string, at: number, mark: string): number {
  let end = at
  while (source[end] === mark) end += 1
  return end - at
}

const starRunAt = (source: string, at: number) => runAt(source, at, "*")

type Ahead = {
  readonly italic: readonly boolean[]
  readonly bold: readonly boolean[]
  readonly underline: readonly boolean[]
  readonly strike: readonly boolean[]
  readonly close: readonly number[]
  readonly stop: readonly number[]
}

function aheadOf(source: string): Ahead {
  const size = source.length
  const flags = () => Array.from({ length: size + 2 }, () => false)
  const ends = () => Array.from({ length: size + 2 }, (_, at) => at)
  const run = Array.from({ length: size + 1 }, () => 1)
  const spaced = flags()
  for (let at = size - 2; at >= 0; at -= 1) if (source[at + 1] === source[at]) run[at] = run[at + 1]! + 1
  for (let at = 0; at < size; at += 1) spaced[at] = isSpace(source[at])
  const [italic, bold, underline, strike] = [flags(), flags(), flags(), flags()]
  const [close, stop] = [ends(), ends()]
  for (let at = size - 1; at >= 0; at -= 1) {
    const char = source[at]
    const count = run[at]!
    const after = at === 0 || !spaced[at - 1]
    const next = at + (char === "\\" ? 2 : 1)
    const closing = (flag: readonly boolean[], mark: string, closes: boolean) =>
      char === mark ? (closes && after) || flag[at + count]! : flag[next]!
    italic[at] = closing(italic, "*", count === 1 || count === 3)
    bold[at] = closing(bold, "*", count === 2 || count === 3)
    underline[at] = closing(underline, "+", count === 2)
    strike[at] = closing(strike, "~", count === 2)
    close[at] = char === "]" ? at : close[next]!
    stop[at] = char === ")" || spaced[at] ? at : stop[char === "\\" && at + 1 < size ? at + 2 : at + 1]!
  }
  return { italic, bold, underline, strike, close, stop }
}

function linkAt(
  source: string,
  at: number,
  ahead: Ahead,
): { readonly label: string; readonly url: string; readonly end: number } | undefined {
  const close = ahead.close[at + 1]!
  if (close >= source.length || close === at + 1 || source[close + 1] !== "(") return undefined
  const stop = ahead.stop[close + 2]!
  if (source[stop] !== ")" || stop === close + 2) return undefined
  let url = ""
  for (let cursor = close + 2; cursor < stop; cursor += 1) {
    if (source[cursor] === "\\" && cursor + 1 < source.length) cursor += 1
    url += source[cursor]
  }
  return { label: source.slice(at + 1, close), url, end: stop + 1 }
}

function inline(source: string, base: Look): readonly Piece[] {
  const pieces: Piece[] = []
  let look = base
  let known: Ahead | undefined
  const ahead = () => (known ??= aheadOf(source))
  const add = (text: string, as: Look) => {
    const last = pieces[pieces.length - 1]
    if (last !== undefined && sameLook(last.look, as)) pieces[pieces.length - 1] = { text: last.text + text, look: as }
    else pieces.push({ text, look: as })
  }
  let at = 0
  while (at < source.length) {
    const char = source[at] as string
    if (char === "\\" && at + 1 < source.length && escapable.test(source[at + 1] as string)) {
      add(source[at + 1] as string, look)
      at += 2
    } else if (char === "*") {
      const count = starRunAt(source, at)
      const after = at + count
      const flags = flagsOf(count)
      const opens = flags.filter((flag) => !look[flag])
      const closes = flags.filter((flag) => look[flag])
      const valid =
        flags.length > 0 &&
        (opens.length === 0 || (after < source.length && !isSpace(source[after]))) &&
        (closes.length === 0 || (at > 0 && !isSpace(source[at - 1]))) &&
        opens.every((flag) => ahead()[flag][after])
      if (valid)
        look = {
          ...look,
          bold: flags.includes("bold") ? !look.bold : look.bold,
          italic: flags.includes("italic") ? !look.italic : look.italic,
        }
      else add(source.slice(at, after), look)
      at = after
    } else if (char === "+" || char === "~") {
      const count = runAt(source, at, char)
      const after = at + count
      const flag = char === "+" ? "underline" : "strike"
      const pair = count === 2
      const opens = pair && !look[flag] && after < source.length && !isSpace(source[after]) && ahead()[flag][after]!
      const closes = pair && look[flag] && !isSpace(source[at - 1])
      if (opens || closes) look = { ...look, [flag]: !look[flag] }
      else add(source.slice(at, after), look)
      at = after
    } else if (char === "[") {
      const found = linkAt(source, at, ahead())
      if (found === undefined) {
        add(char, look)
        at += 1
      } else {
        for (const piece of inline(found.label, { ...look, link: found.url })) add(piece.text, piece.look)
        at = found.end
      }
    } else {
      add(char, look)
      at += 1
    }
  }
  return pieces
}

type Item = { readonly kind: "bullet" | "number"; readonly level: number }

function listMarkOf(line: string): RegExpExecArray | undefined {
  const found = listLine.exec(line)
  if (found === null) return undefined
  const number = Number.parseInt(found[2] as string, 10)
  return Number.isNaN(number) || (number >= listStart.min && number <= listStart.max) ? found : undefined
}

function itemOf(line: string): Item | undefined {
  const found = listMarkOf(line)
  if (found === undefined) return undefined
  const level = Math.min(maxLevel, Math.floor((found[1]?.length ?? 0) / 2))
  return { kind: (found[2] as string).endsWith(".") ? "number" : "bullet", level }
}

function looseBlanks(lines: readonly string[], blank: (line: string) => boolean): readonly boolean[] {
  const items = lines.map(itemOf)
  const ahead: (Item | undefined)[] = []
  let next: Item | undefined
  for (let at = lines.length - 1; at >= 0; at -= 1) {
    ahead[at] = next
    if (!blank(lines[at]!)) next = items[at]
  }
  const loose: boolean[] = []
  const atMost: (Item | undefined)[] = []
  let before: Item | undefined
  for (const [at, line] of lines.entries()) {
    const after = ahead[at]
    if (!blank(line)) before = items[at]
    else if (before !== undefined && after !== undefined) {
      const sibling = atMost[after.level]
      loose[at] =
        after.level > before.level ||
        (sibling !== undefined && sibling.level === after.level && sibling.kind === after.kind)
    }
    const item = items[at]
    if (item !== undefined) for (let level = item.level; level <= maxLevel; level += 1) atMost[level] = item
  }
  return loose
}

export function textFromMarkdown(markdown: string, style: TextStyleName): Text {
  const lines = markdown.replace(/\t/g, "  ").split(/\r?\n/)
  const blank = (line: string) => line.trim() === ""
  const first = lines.findIndex((line) => !blank(line))
  const last = lines.findLastIndex((line) => !blank(line))
  const kept = first < 0 ? [] : lines.slice(first, last + 1)
  const lists: Para[] = []
  const written: number[] = []
  const pieces: Piece[] = []
  const loose = looseBlanks(kept, blank)
  for (const [at, line] of kept.entries()) {
    if (blank(line) && loose[at] === true) continue
    const found = listMarkOf(line)
    const body = found === undefined ? line.trimStart() : (found[3] as string)
    const parsed = blank(line) ? [] : inline(body, plain)
    if (lists.length > 0) pieces.push({ text: "\n", look: plain })
    pieces.push(...parsed)
    const marker = found?.[2]
    const level = Math.min(maxLevel, Math.floor((found?.[1]?.length ?? 0) / 2))
    written.push(Number.parseInt(marker ?? "", 10))
    lists.push(
      marker === undefined
        ? {}
        : { list: marker.endsWith(".") ? "number" : "bullet", ...(level === 0 ? {} : { level }) },
    )
  }
  if (lists.length === 0) lists.push({})
  const counted = listNumbers(lists)
  const starts: number[] = []
  const paras = lists.map((para, at): Para => {
    if (counted[at] === undefined) return para
    const level = para.level ?? 0
    if (counted[at] === listStart.min) starts[level] = written[at] as number
    const startAt = starts[level] as number
    return startAt === listStart.min ? para : { ...para, startAt }
  })
  const spans: { end: number; bold?: true; italic?: true; underline?: true; strike?: true; link?: string }[] = []
  let end = 0
  for (const { text, look } of pieces) {
    end += text.length
    const last = spans[spans.length - 1]
    const same =
      last !== undefined &&
      (last.bold === true) === look.bold &&
      (last.italic === true) === look.italic &&
      (last.underline === true) === look.underline &&
      (last.strike === true) === look.strike &&
      last.link === look.link
    if (same) last.end = end
    else
      spans.push({
        end,
        ...(look.bold ? { bold: true as const } : {}),
        ...(look.italic ? { italic: true as const } : {}),
        ...(look.underline ? { underline: true as const } : {}),
        ...(look.strike ? { strike: true as const } : {}),
        ...(look.link === undefined ? {} : { link: look.link }),
      })
  }
  const styled = spans.some(
    (span) => span.bold || span.italic || span.underline || span.strike || span.link !== undefined,
  )
  return {
    chars: pieces.map((piece) => piece.text).join(""),
    spans: styled ? spans : [],
    paras,
    style,
    resize: "height",
    alignV: "top",
  }
}

const lookOf = (span: Span | undefined): Look => ({
  bold: span?.bold === true,
  italic: span?.italic === true,
  underline: span?.underline === true,
  strike: span?.strike === true,
  ...(span?.link === undefined ? {} : { link: span.link }),
})

const escapeWords = (words: string) => words.replace(/[\\*[\]+~]/g, "\\$&")
const escapeAddress = (address: string) => address.replace(/[\\)]/g, (char) => `\\${char}`)
const styled = (look: Look) => look.bold || look.italic || look.underline || look.strike || look.link !== undefined

type Ends = readonly (Span | { readonly end: number })[]

function runsOf(chars: string, spans: Ends, first: number, from: number, to: number): readonly Piece[] {
  const pieces: Piece[] = []
  let start = first === 0 ? 0 : spans[first - 1]!.end
  for (let at = first; at < spans.length && start < to; at += 1) {
    const span = spans[at]!
    const part = chars.slice(Math.max(start, from), Math.min(span.end, to))
    start = span.end
    if (part === "") continue
    const look = lookOf(span)
    const core = part.trim()
    if (!styled(look) || core === "") {
      pieces.push({ text: part, look: plain })
      continue
    }
    const lead = part.slice(0, part.indexOf(core))
    pieces.push(...(lead === "" ? [] : [{ text: lead, look: plain }]), { text: core, look })
    const trail = part.slice(lead.length + core.length)
    if (trail !== "") pieces.push({ text: trail, look: plain })
  }
  const merged: Piece[] = []
  for (const piece of pieces) {
    const last = merged[merged.length - 1]
    if (last !== undefined && sameLook(last.look, piece.look))
      merged[merged.length - 1] = { text: last.text + piece.text, look: piece.look }
    else merged.push(piece)
  }
  return merged
}

const starsOf = (look: Look) => (look.bold ? 2 : 0) + (look.italic ? 1 : 0)

function markerDelta(from: Look, to: Look): string {
  if (from.underline === to.underline && from.strike === to.strike) {
    const count = (from.bold === to.bold ? 0 : 2) + (from.italic === to.italic ? 0 : 1)
    return "*".repeat(count)
  }
  let out = "*".repeat(starsOf(from))
  if (from.strike && !to.strike) out += "~~"
  if (from.underline && !to.underline) out += "++"
  if (!from.underline && to.underline) out += "++"
  if (!from.strike && to.strike) out += "~~"
  return out + "*".repeat(starsOf(to))
}

function lineOf(chars: string, spans: Ends, first: number, from: number, to: number): string {
  let out = ""
  let state = plain
  for (const { text: words, look } of runsOf(chars, spans, first, from, to)) {
    out += markerDelta(state, look)
    state = { bold: look.bold, italic: look.italic, underline: look.underline, strike: look.strike }
    out += look.link === undefined ? escapeWords(words) : `[${escapeWords(words)}](${escapeAddress(look.link)})`
  }
  return out + markerDelta(state, plain)
}

const readsAsMark = /^(?:\s|[-+] |\d+\. )/

const asWords = (line: string) =>
  !readsAsMark.test(line) ? line : /^\d/.test(line) ? line.replace(/^(\d+)\. /, "$1\\. ") : `\\${line}`

export function textToMarkdown(text: Text): string {
  const numbers = listNumbers(text.paras)
  const spans: Ends = text.spans.length === 0 ? [{ end: text.chars.length }] : text.spans
  const lines: string[] = []
  let from = 0
  let first = 0
  text.chars.split("\n").forEach((chars, at) => {
    const para = text.paras[at] ?? {}
    const body = lineOf(text.chars, spans, first, from, from + chars.length)
    from += chars.length + 1
    while (first < spans.length && spans[first]!.end <= from) first += 1
    const level = para.level ?? 0
    const marker =
      para.list === undefined ? "" : `${"  ".repeat(level)}${para.list === "bullet" ? "-" : `${numbers[at]}.`} `
    lines.push(body === "" ? "" : `${marker}${asWords(body)}`)
  })
  return lines.join("\n").trim() === "" ? "" : lines.join("\n")
}
