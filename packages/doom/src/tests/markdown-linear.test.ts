import fc from "fast-check"
import { describe, expect, it, vi } from "vitest"
import { type Para, type Span, type Text, listNumbers, textFromMarkdown, textToMarkdown } from "../model/index.js"

type Look = {
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  readonly strike: boolean
  readonly link?: string
}
type Piece = { readonly text: string; readonly look: Look }

const plain: Look = { bold: false, italic: false, underline: false, strike: false }
const sameLook = (a: Look, b: Look) =>
  a.bold === b.bold &&
  a.italic === b.italic &&
  a.underline === b.underline &&
  a.strike === b.strike &&
  a.link === b.link
const lookOf = (span: Span | undefined): Look => ({
  bold: span?.bold === true,
  italic: span?.italic === true,
  underline: span?.underline === true,
  strike: span?.strike === true,
  ...(span?.link === undefined ? {} : { link: span.link }),
})
const escapeWords = (words: string) => words.replace(/[\\*[\]+~]/g, (char) => `\\${char}`)
const escapeAddress = (address: string) => address.replace(/[\\)]/g, (char) => `\\${char}`)
const styled = (look: Look) => look.bold || look.italic || look.underline || look.strike || look.link !== undefined

function mainRunsOf(text: Text, from: number, to: number): readonly Piece[] {
  const spans = text.spans.length === 0 ? [{ end: text.chars.length }] : text.spans
  const pieces: Piece[] = []
  let start = 0
  for (const span of spans) {
    const part = text.chars.slice(Math.max(start, from), Math.min(span.end, to))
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

function mainLineOf(text: Text, from: number, to: number): string {
  let out = ""
  let state = plain
  for (const { text: words, look } of mainRunsOf(text, from, to)) {
    out += markerDelta(state, look)
    state = { bold: look.bold, italic: look.italic, underline: look.underline, strike: look.strike }
    out += look.link === undefined ? escapeWords(words) : `[${escapeWords(words)}](${escapeAddress(look.link)})`
  }
  return out + markerDelta(state, plain)
}

const asWords = (line: string) =>
  line
    .replace(/^(\s)/, "\\$1")
    .replace(/^([-+]) /, "\\$1 ")
    .replace(/^(\d+)\. /, "$1\\. ")

function mainTextToMarkdown(text: Text): string {
  const numbers = listNumbers(text.paras)
  const lines: string[] = []
  let from = 0
  text.chars.split("\n").forEach((chars, at) => {
    const para = text.paras[at] ?? {}
    const body = mainLineOf(text, from, from + chars.length)
    from += chars.length + 1
    const level = para.level ?? 0
    const marker =
      para.list === undefined ? "" : `${"  ".repeat(level)}${para.list === "bullet" ? "-" : `${numbers[at]}.`} `
    lines.push(body === "" ? "" : `${marker}${asWords(body)}`)
  })
  return lines.join("\n").trim() === "" ? "" : lines.join("\n")
}

const textOf = (chars: string, spans: readonly Span[] = [], paras?: readonly Para[]): Text => ({
  chars,
  spans,
  paras: paras ?? chars.split("\n").map(() => ({})),
  style: "body",
  resize: "height",
  alignV: "top",
})

const units = [
  ..."ab Z09.-+*~[]()\\_`#>!:\t\n\n\n",
  " ",
  " ",
  "‏",
  "́",
  "א",
  "ا",
  "\ud83d",
  "\ude00",
  "😀",
  "1. ",
  "- ",
  "**",
  "~~",
  "++",
  "[x](y)",
]
const charsArb = fc.array(fc.constantFrom(...units), { maxLength: 40 }).map((parts) => parts.join(""))
const lookArb = fc.record(
  {
    bold: fc.constant(true),
    italic: fc.constant(true),
    underline: fc.constant(true),
    strike: fc.constant(true),
    link: fc.constantFrom("https://a.b/c", "x)y", "a\\b", "n:1", ""),
    size: fc.constantFrom(10, 24),
  },
  { requiredKeys: [] },
)
const paraArb = fc.record(
  {
    list: fc.constantFrom("bullet" as const, "number" as const),
    level: fc.integer({ min: 0, max: 8 }),
    startAt: fc.integer({ min: 1, max: 32_767 }),
  },
  { requiredKeys: [] },
)

const textArb = charsArb.chain((chars) => {
  const lines = chars.split("\n").length
  const ends = fc
    .uniqueArray(fc.integer({ min: 1, max: Math.max(1, chars.length) }), { maxLength: chars.length })
    .map((picked) => [...picked.filter((end) => end < chars.length), chars.length].sort((a, b) => a - b))
  const spans =
    chars === ""
      ? fc.constant([] as Span[])
      : fc.oneof(
          fc.constant([] as Span[]),
          ends.chain((sorted) => fc.tuple(...sorted.map((end) => lookArb.map((look): Span => ({ ...look, end }))))),
        )
  return fc
    .tuple(spans, fc.array(paraArb, { minLength: lines, maxLength: lines }))
    .map(([given, paras]) => textOf(chars, given, paras))
})

const long = (count: number, line: string) => Array.from({ length: count }, () => line).join("\n")
const everyOther = (chars: string, each: (at: number) => Omit<Span, "end">) =>
  Array.from({ length: chars.length }, (_, at): Span => ({ end: at + 1, ...each(at) }))

const edges: readonly (readonly [string, Text])[] = [
  ["empty", textOf("")],
  ["only line breaks", textOf("\n\n\n")],
  ["one span over the whole text", textOf("Revenue\ngrew  \n  fast", [{ end: 21, bold: true }])],
  ["adjacent spans of one look", textOf("abcd", [{ end: 1, bold: true }, { end: 2, bold: true }, { end: 4 }])],
  ["a span ending inside a surrogate pair", textOf("a😀b", [{ end: 2, bold: true }, { end: 4 }])],
  ["a span ending inside a combining sequence", textOf("ée", [{ end: 1, italic: true }, { end: 3 }])],
  ["right to left runs", textOf("שלום world", [{ end: 4, bold: true }, { end: 10 }])],
  [
    "a link inside bold",
    textOf("see the plan", [
      { end: 4, bold: true },
      { end: 12, bold: true, link: "https://a.b/c)" },
    ]),
  ],
  [
    "lists of every kind",
    textOf(
      "one\ntwo\nthree\nfour",
      [],
      [{ list: "number", startAt: 7 }, { list: "number", level: 2 }, { list: "bullet" }, {}],
    ),
  ],
  ["marks that need escaping", textOf("1. *a* [b](c) ~~d~~ ++e++ \\ - f\n- g\n+ h\n 9. i")],
  ["100,000 one-character paragraphs", textOf(long(100_000, "a"))],
  ["one 100,000-character paragraph", textOf("a*".repeat(50_000))],
  [
    "100,000 one-character spans",
    textOf(
      "ab".repeat(50_000),
      everyOther("ab".repeat(50_000), (at) => (at % 2 === 0 ? { bold: true } : {})),
    ),
  ],
  [
    "2,660 paragraphs and 5,319 spans",
    textOf(
      long(2_660, "a"),
      everyOther(long(2_660, "a"), (at) => (at % 4 === 0 ? { bold: true } : {})),
    ),
  ],
]

function counted(text: Text): { readonly text: Text; readonly reads: () => number } {
  let reads = 0
  const watched = <T extends object>(items: readonly T[]): readonly T[] =>
    new Proxy(items, {
      get(target, key, receiver) {
        if (typeof key === "string" && /^\d+$/.test(key)) reads += 1
        return Reflect.get(target, key, receiver)
      },
    })
  return { text: { ...text, spans: watched(text.spans), paras: watched(text.paras) }, reads: () => reads }
}

describe("textToMarkdown at any size", () => {
  it("writes the same words as the reader it replaced for every edge a deck's text can reach", () => {
    for (const [, text] of edges) expect(textToMarkdown(text)).toBe(mainTextToMarkdown(text))
  })

  it("writes the same words as the reader it replaced for any text of words, marks, spans and lists", () => {
    fc.assert(
      fc.property(textArb, (text) => {
        expect(textToMarkdown(text)).toBe(mainTextToMarkdown(text))
      }),
      { numRuns: 3_000 },
    )
  })

  it("reads each paragraph and span a few times however many there are", () => {
    for (const paragraphs of [1_000, 10_000, 100_000]) {
      const chars = long(paragraphs, "ab")
      const spans = Array.from({ length: paragraphs * 2 }, (_, at): Span => {
        const end = Math.floor(at / 2) * 3 + (at % 2 === 0 ? 1 : 2)
        return { end, ...(at % 2 === 0 ? { bold: true } : {}) }
      })
      const { text, reads } = counted(textOf(chars, spans))
      textToMarkdown(text)
      expect(reads() / (paragraphs + spans.length)).toBeLessThan(4)
    }
  })
})

const callsDuring = (owner: object, method: string, work: () => void): number => {
  const spy = vi.spyOn(owner as Record<string, () => unknown>, method)
  try {
    work()
    return spy.mock.calls.length
  } finally {
    spy.mockRestore()
  }
}

const agentWords: readonly (readonly [string, (size: number) => string, object, string])[] = [
  ["blank lines", (size) => `a${"\n".repeat(size)}b`, String.prototype, "trim"],
  ["a list around blank lines", (size) => `- a${"\n".repeat(size)}- b`, String.prototype, "trim"],
  ["stars that never close", (size) => "*a ".repeat(size / 4), RegExp.prototype, "test"],
  ["marks that never close", (size) => "++a ~~a ".repeat(size / 8), RegExp.prototype, "test"],
  ["links that never close", (size) => "[a](b".repeat(size / 5), RegExp.prototype, "test"],
]

describe("textFromMarkdown at any size", () => {
  it.for(agentWords)("reads %s a few times a character however many there are", ([, words, owner, method]) => {
    for (const size of [1_000, 10_000, 100_000])
      expect(callsDuring(owner, method, () => textFromMarkdown(words(size), "body")) / size).toBeLessThan(10)
  })
})
