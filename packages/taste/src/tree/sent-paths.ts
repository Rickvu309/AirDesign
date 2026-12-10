import { bytesOf, limits } from "@airdesign/doom"

import { quote, seen } from "./deck-words.js"
import { fixedFacts } from "./fixed-facts.js"

export type Step = string | number
export type Path = readonly Step[]
export type TextLeaf = { readonly path: Path; readonly text: string }

const most = fixedFacts.refusalEchoChars
const ellipsis = "..."

const control = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u
const lone = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/u

export const counted = (count: number) => count.toLocaleString("en-US")

export const pathWords = (path: Path) =>
  path.map((step, at) => (typeof step === "number" ? `[${String(step)}]` : at === 0 ? step : `.${step}`)).join("")

export function textLeaves(value: unknown, at: Path = []): readonly TextLeaf[] {
  if (typeof value === "string") return [{ path: at, text: value }]
  if (Array.isArray(value)) return value.flatMap((each, index) => textLeaves(each, [...at, index]))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => textLeaves(each, [...at, key]))
  return []
}

export function setAt(value: unknown, [step, ...rest]: Path, to: unknown): unknown {
  if (step === undefined) return to
  if (Array.isArray(value)) return value.map((each, index) => (index === step ? setAt(each, rest, to) : each))
  const record = value as Readonly<Record<string, unknown>>
  return { ...record, [step]: setAt(record[step], rest, to) }
}

export function cut(text: string, bytes: number): string {
  let size = 0
  let end = 0
  for (const char of text) {
    size += bytesOf(char)
    if (size > bytes) break
    end += char.length
  }
  return text.slice(0, end)
}

export const longBlank = (text: string) => text.length > most && /^\s*$/u.test(text) && /[\n\t]/u.test(text)

export const unsafeWords = (text: string) =>
  control.test(text)
    ? "contains a control character. Remove it."
    : lone.test(text)
      ? "contains half of an emoji or symbol, a lone surrogate. Remove it."
      : longBlank(text)
        ? "is only spaces and line breaks. Leave it empty or write words."
        : undefined

export function leafFault(value: unknown, at: Path, accepts: (value: unknown) => boolean) {
  const leaves = textLeaves(value, at)
  for (const { path, text } of leaves) {
    const words = unsafeWords(text)
    if (words !== undefined) return { path, words: `${pathWords(path)} ${words}` }
  }
  for (const { path, text } of leaves) {
    const size = bytesOf(text)
    if (size > limits.valueBytes && accepts(setAt(value, path.slice(at.length), cut(text, limits.valueBytes))))
      return {
        path,
        words: `${pathWords(path)} is ${counted(size)} bytes; keep it to ${counted(limits.valueBytes)} bytes or fewer.`,
      }
  }
  return undefined
}

const shortened = (text: string) => `${[...text].slice(0, most - ellipsis.length).join("")}${ellipsis}`

const quoted = /"(?:[^"\\]|\\.)*"(?:, "(?:[^"\\]|\\.)*")+/gu
const listedMost = fixedFacts.refusalListedNames

const fewer = (note: string) =>
  note.replace(quoted, (run) => {
    const names = run.match(/"(?:[^"\\]|\\.)*"/gu) ?? []
    return names.length <= listedMost
      ? run
      : `${names.slice(0, listedMost - 1).join(", ")} and ${counted(names.length - listedMost + 1)} more`
  })

export function clipped(note: string, sent: unknown, held: unknown = sent): string {
  const long = [...textLeaves(sent), ...textLeaves(held)]
    .flatMap(({ text }) => [
      text,
      text.trim(),
      text.trim().replace(/\s+/gu, " "),
      JSON.stringify(text).slice(1, -1),
      quote(text).slice(1, -1),
    ])
    .map(seen)
    .filter((text) => [...text].length > most)
    .toSorted((left, right) => right.length - left.length)
  return fewer(
    long.reduce((said, text) => (said.includes(text) ? said.replaceAll(text, shortened(text)) : said), seen(note)),
  )
}

export function sentLeaves(sent: unknown, keys: ReadonlySet<string>): readonly TextLeaf[] {
  if (typeof sent !== "object" || sent === null || Array.isArray(sent)) return []
  return Object.entries(sent)
    .filter(([key]) => keys.has(key))
    .flatMap(([key, value]) => textLeaves(value, [key]))
}

export function timesIn(whole: string, part: string): number {
  if (part === "") return 0
  let count = 0
  for (let at = whole.indexOf(part); at !== -1; at = whole.indexOf(part, at + part.length)) count += 1
  return count
}
