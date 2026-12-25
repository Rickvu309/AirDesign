export type Feel = ReadonlyMap<string, number>

export const feelOf = (tags: string): Feel =>
  new Map(
    tags
      .split(" ")
      .filter((tag) => tag !== "")
      .map((tag) => {
        const [name = "", worth = "0"] = tag.split(":")
        return [name, Number(worth) / 100]
      }),
  )

export type Word = readonly string[]

const idle = new Set(
  "a an like and for of in on the to with font fonts typeface palette palettes color colors colour colours deck slide slides pitch brand style tone tones look".split(
    " ",
  ),
)

const longestQuery = 300
const mostWords = 16

export const asRead = (query: string) => query.slice(0, longestQuery).normalize("NFC")

export const plain = (query: string) =>
  asRead(query).toLowerCase().normalize("NFD").replaceAll(/\p{M}/gu, "").replaceAll("đ", "d")

const formsOf = (word: string): Word =>
  word.endsWith("ies") && word.length > 5
    ? [word, `${word.slice(0, -3)}y`]
    : word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
      ? [word, word.slice(0, -1)]
      : [word]

export const wordsOf = (query: string): readonly Word[] =>
  [...new Set(plain(query).match(/[\p{L}\p{N}]+/gu))]
    .filter((word) => !idle.has(word))
    .slice(0, mostWords)
    .map(formsOf)

const near = 0.85

type Meanings = ReadonlyMap<string, readonly string[]>

export const meaningsOf = (groups: Readonly<Record<string, string>>): Meanings => {
  const meanings = new Map<string, string[]>()
  for (const [tags, words] of Object.entries(groups))
    for (const word of words.split(" ")) meanings.set(word, [...(meanings.get(word) ?? []), ...tags.split(" ")])
  return meanings
}

export function feelFit(feel: Feel, words: readonly Word[], meanings: Meanings): number {
  if (words.length === 0) return 0
  const worth = words.map((forms) =>
    Math.max(
      ...forms.flatMap((word) => [
        feel.get(word) ?? 0,
        ...(meanings.get(word) ?? []).map((tag) => (feel.get(tag) ?? 0) * near),
      ]),
    ),
  )
  return worth.reduce((sum, each) => sum + each, 0) / words.length
}
