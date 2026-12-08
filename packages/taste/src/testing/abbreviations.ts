import { labelledWords } from "../families/labels/card-labels.js"

const wordPattern = /[A-Za-z][A-Za-z0-9]*/g
const capitalRun = /[A-Z]{2}/
const capitals = /[A-Z]/g
const shortestCamel = 5

export function isAbbreviation(word: string): boolean {
  if (/^[A-Z][A-Z0-9]+$/.test(word)) return true
  if (/^[a-z][0-9]+$/.test(word)) return true
  if (/^[a-z]/.test(word) && !/[A-Z]/.test(word)) return false
  if (capitalRun.test(word)) return true
  return word.length <= shortestCamel && (word.match(capitals)?.length ?? 0) >= 2
}

const versionPattern = /\bv\d+(?:\.\d+)+/g

export function abbreviationsIn(text: string): readonly string[] {
  return [...new Set((text.replace(versionPattern, " ").match(wordPattern) ?? []).filter(isAbbreviation))]
}

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export function spelledOut(text: string, abbreviation: string): boolean {
  const word = escaped(abbreviation)
  const before = new RegExp(`[A-Za-z]{3,}[\\s-]*\\(${word}\\)`)
  const after = new RegExp(`(?<![A-Za-z0-9])${word}\\s*\\(([A-Za-z][^)]{2,})\\)`)
  return before.test(text) || after.test(text)
}

export type Exception =
  | { readonly scope: "everywhere"; readonly reason: string }
  | { readonly scope: "blocks"; readonly reason: string; readonly blocks: readonly string[] }

export type Allowlist = Readonly<Record<string, Exception>>

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((entry) => typeof entry === "string")

export function parseAllowlist(json: unknown): Allowlist {
  if (typeof json !== "object" || json === null || Array.isArray(json)) throw new Error("allowlist must be an object")
  return Object.fromEntries(
    Object.entries(json).map(([term, entry]): [string, Exception] => {
      if (typeof entry === "string") return [term, { scope: "everywhere", reason: entry }]
      const { reason, blocks } = (entry ?? {}) as { reason?: unknown; blocks?: unknown }
      if (typeof reason === "string" && isStrings(blocks)) return [term, { scope: "blocks", reason, blocks }]
      throw new Error(`${term}: write a reason string, or { "reason": string, "blocks": [block names] }`)
    }),
  )
}

export function scopeNote(allowed: Allowlist, term: string): string {
  const entry = allowed[term]
  return entry?.scope === "blocks" ? ` ${term} is allowlisted only for ${entry.blocks.join(", ")}.` : ""
}

const covers = (entry: Exception | undefined, block: string) =>
  entry !== undefined && (entry.scope === "everywhere" || entry.blocks.includes(block))

export function unexplained(text: string, allowed: Allowlist, block: string): readonly string[] {
  return abbreviationsIn(text).filter(
    (word) => !covers(Object.hasOwn(allowed, word) ? allowed[word] : undefined, block) && !spelledOut(text, word),
  )
}

type Kind = Parameters<typeof labelledWords>[0]

export function inAuthorCasing(text: string, parts: readonly Kind[]): string {
  const kinds = new Map(
    parts.flatMap((part) => {
      const { context } = labelledWords(part)
      const type = part.type.trim()
      const technology = part.technology.trim()
      const apart = [type, technology].filter(Boolean).map((word) => [word.toUpperCase(), word] as const)
      return [[context, context === type.toUpperCase() ? type : `${type} · ${technology}`] as const, ...apart]
    }),
  )
  const stacked = new Map([...kinds].map(([context, author]) => [context.replace(" · ", "\n"), author] as const))
  const lines = text.split("\n")
  return lines
    .flatMap((line, at) => {
      const apart = `${lines[at - 1] ?? ""}\n${line}`
      const together = `${line}\n${lines[at + 1] ?? ""}`
      if (stacked.has(apart)) return []
      return [stacked.get(together) ?? kinds.get(line) ?? line]
    })
    .join("\n")
}

export function unshouted(text: string, written: string): string {
  const spelled = new Map(
    (written.replace(/[\w-]+\/[\w-]+/g, " ").match(wordPattern) ?? [])
      .filter((word) => /^[A-Za-z][a-z]{3}/.test(word))
      .map((word) => [word.toLowerCase(), word] as const),
  )
  return text.replace(wordPattern, (word) =>
    /^[A-Z][A-Z0-9]+$/.test(word) ? (spelled.get(word.toLowerCase()) ?? word) : word,
  )
}
