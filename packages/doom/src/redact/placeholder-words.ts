import { graphemes } from "../model/index.js"

export type PlaceholderVocabulary = {
  readonly latin: readonly string[]
  readonly scripts: {
    readonly han: readonly string[]
    readonly hiragana: readonly string[]
    readonly katakana: readonly string[]
    readonly hangul: readonly string[]
  }
  readonly units: readonly string[]
  readonly symbols: readonly string[]
  readonly common: readonly string[]
  readonly untitled: string
}

export type Draw = () => number

type Script = keyof PlaceholderVocabulary["scripts"] | "latin"
type Kind = Script | "digit" | "numeral" | "other" | "emoji" | "dropped"
type Run = { readonly kind: Kind; readonly graphemes: string[] }

const letter = /^\p{L}/u
const decimal = /^\p{Nd}/u
const numeral = /^\p{N}/u
const scripts: readonly (readonly [Script, RegExp])[] = [
  ["han", /^\p{Script=Han}/u],
  ["hiragana", /^\p{Script=Hiragana}/u],
  ["katakana", /^\p{Script=Katakana}/u],
  ["hangul", /^\p{Script=Hangul}/u],
]

const kept = /^[\s\p{P}\p{Sc}\p{Sm}^`]$/u
const emoji = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const invisible = /\p{Cf}/gu
const enclosedLetters = [
  [0x1f130, 0x1f149],
  [0x1f150, 0x1f169],
  [0x1f170, 0x1f189],
] as const

const enclosedLetter = (grapheme: string): boolean => {
  const code = grapheme.codePointAt(0) ?? 0
  return enclosedLetters.some(([from, to]) => code >= from && code <= to)
}

function kindRead(grapheme: string): Kind {
  if (enclosedLetter(grapheme)) return "latin"
  if (decimal.test(grapheme)) return "digit"
  if (numeral.test(grapheme)) return "numeral"
  const plain = grapheme.replace(invisible, "").normalize("NFKC")
  if (decimal.test(plain) || numeral.test(plain)) return "numeral"
  if (letter.test(plain)) return scripts.find(([, pattern]) => pattern.test(plain))?.[0] ?? "latin"
  if (emoji.test(grapheme)) return "emoji"
  if (plain === "" || !kept.test(plain)) return "dropped"
  return "other"
}

const asciiKinds = Array.from({ length: 128 }, (_, code) => kindRead(String.fromCharCode(code)))

const kindOf = (grapheme: string): Kind =>
  grapheme.length === 1 && grapheme.charCodeAt(0) < 128 ? asciiKinds[grapheme.charCodeAt(0)]! : kindRead(grapheme)

export const needsPlaceholder = (chars: string): boolean =>
  [...graphemes(chars)].some(({ segment }) => kindOf(segment) !== "other")

function runsOf(chars: string): readonly Run[] {
  const runs: Run[] = []
  for (const { segment } of graphemes(chars)) {
    const kind = kindOf(segment)
    const last = runs.at(-1)
    if (last !== undefined && last.kind === kind && kind !== "other") last.graphemes.push(segment)
    else runs.push({ kind, graphemes: [segment] })
  }
  return runs
}

export function digitValue(grapheme: string): number {
  const plain = Number(grapheme.normalize("NFKC"))
  if (Number.isInteger(plain) && plain >= 0 && plain <= 9) return plain
  const code = grapheme.codePointAt(0) ?? 48
  let value = 0
  while (value < 9 && decimal.test(String.fromCodePoint(code - value - 1))) value += 1
  return value
}

const isUpper = (grapheme: string): boolean => grapheme !== grapheme.toLowerCase()
const isNumber = (run: Run | undefined): boolean => run?.kind === "digit" || run?.kind === "numeral"

function cased(word: string, like: readonly string[]): string {
  if (like.length > 1 && like.every(isUpper)) return word.toUpperCase()
  return isUpper(like[0] ?? "") ? word.charAt(0).toUpperCase() + word.slice(1) : word
}

const emptied = "-"

export function placeholderMaker(vocabulary: PlaceholderVocabulary, draw: Draw): (chars: string) => string {
  const byLength = new Map<number, string[]>()
  for (const word of vocabulary.latin) byLength.set(word.length, [...(byLength.get(word.length) ?? []), word])
  const longest = Math.max(1, ...byLength.keys())
  const units = new Set(vocabulary.units.map((unit) => unit.toLowerCase()))
  const pick = <T>(list: readonly T[]): T | undefined => list[Math.floor(draw() * list.length)]
  const digit = (from: number) => from + Math.floor(draw() * (10 - from))

  function wordOf(length: number, avoid: string): string {
    const exact = byLength.get(Math.min(length, longest)) ?? []
    const chosen = pick(exact.filter((word) => word !== avoid)) ?? exact[0] ?? "a"
    return length <= longest ? chosen : (chosen + "s".repeat(length)).slice(0, length)
  }

  function digits(run: Run): string {
    return run.graphemes
      .map((each, at) => {
        const next = digit(at === 0 && run.graphemes.length > 1 ? 1 : 0)
        if (run.kind === "numeral") return String(Math.max(1, next))
        const code = each.codePointAt(0) ?? 48
        return String.fromCodePoint(code - digitValue(each) + next)
      })
      .join("")
  }

  const unitBesideNumber = (runs: readonly Run[], at: number): boolean =>
    runs[at]!.kind === "latin" &&
    units.has(runs[at]!.graphemes.join("").toLowerCase()) &&
    (isNumber(runs[at - 1]) || isNumber(runs[at + 1]))

  return (chars) => {
    const made = placed(chars)
    return made === "" && chars !== "" ? emptied : made
  }

  function placed(chars: string): string {
    const runs = runsOf(chars)
    return runs
      .map((run, at) => {
        if (run.kind === "other" || unitBesideNumber(runs, at)) return run.graphemes.join("")
        if (run.kind === "dropped") return ""
        if (run.kind === "emoji") return run.graphemes.map(() => pick(vocabulary.symbols) ?? "").join("")
        if (run.kind === "digit" || run.kind === "numeral") return digits(run)
        if (run.kind === "latin") {
          const source = run.graphemes.join("").toLowerCase()
          return cased(wordOf(run.graphemes.length, source), run.graphemes)
        }
        const pool = vocabulary.scripts[run.kind]
        return run.graphemes.map(() => pick(pool) ?? "").join("")
      })
      .join("")
  }
}

export function shortened(chars: string, share: number): string {
  const all = [...graphemes(chars)].map(({ segment }) => segment)
  const kept = all.slice(0, Math.max(1, Math.floor(all.length * share))).join("")
  const trimmed = kept.trimEnd()
  return trimmed === "" ? (all[0] ?? "") : trimmed
}

export const graphemeCount = (chars: string): number => [...graphemes(chars)].length
