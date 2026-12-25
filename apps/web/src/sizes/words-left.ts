import type { Words } from "@/decks/thumbnail-paint"

export type WordsNote =
  | { readonly kind: "same" }
  | { readonly kind: "changed" }
  | { readonly kind: "left"; readonly words: string; readonly more: number }

const plain = (text: string) => text.toLowerCase().replace(/\s+/gu, " ").trim()

export function wordsNote(first: Words, copy: Words): WordsNote {
  const said = [...copy.values()].map(plain)
  const all = said.join(" ")
  const left = [...first].filter(([id, words]) => !copy.has(id) && !all.includes(plain(words)))
  const [gone] = left
  if (gone !== undefined) return { kind: "left", words: gone[1].replace(/\s+/gu, " "), more: left.length - 1 }
  const kept = [...first.values()].every((words) => all.includes(plain(words)))
  return { kind: kept ? "same" : "changed" }
}
