import { fixedFacts } from "./fixed-facts.js"

declare const quotedBrand: unique symbol
declare const saidBrand: unique symbol

type Quoted = string & { readonly [quotedBrand]: true }

export type Said = string & { readonly [saidBrand]: true }

type Marked = string & { readonly [mark: symbol]: true }

type Spliced = number | Marked

type Fixed<Words extends string> = {} extends Record<Words, true> ? never : Words

type Branded<Value> = [Exclude<keyof Value, keyof string>] extends [never] ? never : Value

type Splice<Value> = Value extends number
  ? Value
  : Value extends string
    ? Branded<Value> | Fixed<Value> | Spliced
    : Spliced

export const quotedChars = fixedFacts.quotedWordChars

const unseen = String.raw`\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}`
const dropped = new RegExp(`[${unseen}]`, "gu")
const breaks = /[\p{Cc}\p{Zl}\p{Zp}\s]+/gu
const shownAsCode = new RegExp(String.raw`[${unseen}\p{Zl}\p{Zp}]`, "gu")

const escaped = (mark: string) =>
  mark
    .split("")
    .map((unit) => `\\u${unit.charCodeAt(0).toString(fixedFacts.hexRadix).padStart(fixedFacts.codeUnitHexDigits, "0")}`)
    .join("")

export function quote(words: string): Quoted {
  const flat = words.replace(dropped, "").replace(breaks, " ").trim()
  const marks = [...flat]
  const kept = marks.length <= quotedChars ? flat : `${marks.slice(0, quotedChars).join("").trimEnd()}…`
  return JSON.stringify(kept) as Quoted
}

export const seen = (words: string): string => words.replace(dropped, "").replace(/[\p{Zl}\p{Zp}]/gu, " ")

export const verbatim = (value: unknown): Quoted => JSON.stringify(value).replace(shownAsCode, escaped) as Quoted

const plainWords = /^(?:[\w.[\]]+|#[0-9a-f]{6})$/u

export const bare = (words: string): Said | undefined => (plainWords.test(words) ? (words as Said) : undefined)

export const joined = <const Separator extends string>(
  parts: readonly (Quoted | Said)[],
  separator: Fixed<Separator>,
): Said => parts.join(separator) as Said

export const figureWords = (words: string): Said => words as Said

export function say<const Values extends readonly unknown[]>(
  parts: TemplateStringsArray,
  ...values: { readonly [At in keyof Values]: Splice<Values[At]> }
): Said {
  return parts.slice(1).reduce((said, part, at) => `${said}${String(values[at])}${part}`, parts[0] ?? "") as Said
}
