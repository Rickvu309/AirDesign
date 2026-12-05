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

export function unexplained(text: string, allowed: Readonly<Record<string, string>>): readonly string[] {
  return abbreviationsIn(text).filter((word) => !Object.hasOwn(allowed, word) && !spelledOut(text, word))
}
