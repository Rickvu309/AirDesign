import type { Thing } from "./split-pairs.js"
import { hasLetters } from "./split-units.js"

const misreadShare = 0.25
const shortest = 4
const mostly = 0.5
const named = 6

const closed = (text: string) => text.replaceAll(/\s+/gu, "")
export const sameWords = (a: string, b: string) => closed(a) === closed(b)

export const saidBy = ({ text, reads }: Pick<Thing, "text" | "reads">) => (text === "" ? (reads ?? "") : text)

function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at)
  for (const [down, letter] of [...a].entries()) {
    const next = [down + 1]
    for (const [at, other] of [...b].entries())
      next.push(Math.min(next[at]! + 1, row[at + 1]! + 1, row[at]! + (letter === other ? 0 : 1)))
    row = next
  }
  return row[b.length]!
}

export function misread(a: string, b: string): boolean {
  const [one, other] = [closed(a).toLowerCase(), closed(b).toLowerCase()]
  if (one === other) return true
  const long = Math.max(one.length, other.length)
  return long >= shortest && long < 200 && lettersApart(one, other) <= Math.max(1, misreadShare * long)
}

export function letterApart(a: string, b: string): boolean {
  const [one, other] = [a.split(" "), b.split(" ")]
  if (one.length !== other.length || /\d/u.test(a + b) || Math.min(a.length, b.length) < named) return false
  const apart = one.flatMap((word, at) => (word === other[at] ? [] : [[word, other[at]!] as const]))
  return (
    apart.length === 1 && apart.every(([x, y]) => Math.min(x.length, y.length) >= shortest && lettersApart(x, y) <= 1)
  )
}

const wordsIn = (text: string) => [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])]

export function rewordedIn(texts: readonly string[]) {
  const count = new Map<string, number>()
  for (const word of texts.flatMap(wordsIn)) count.set(word, (count.get(word) ?? 0) + 1)
  return (was: string, now: string): boolean => {
    const [old, fresh] = [wordsIn(was), new Set(wordsIn(now))]
    const both = old.filter((word) => fresh.has(word) && hasLetters({ text: word }))
    return both.some((word) => count.get(word) === 1) && both.length >= mostly * Math.max(old.length, fresh.size)
  }
}
