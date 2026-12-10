import { fixedFacts } from "./fixed-facts.js"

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

export function quote(words: string): string {
  const flat = words.replace(dropped, "").replace(breaks, " ").trim()
  const marks = [...flat]
  const kept = marks.length <= quotedChars ? flat : `${marks.slice(0, quotedChars).join("").trimEnd()}…`
  return JSON.stringify(kept)
}

export const seen = (words: string): string => words.replace(dropped, "").replace(/[\p{Zl}\p{Zp}]/gu, " ")

export const verbatim = (value: unknown): string => JSON.stringify(value).replace(shownAsCode, escaped)
