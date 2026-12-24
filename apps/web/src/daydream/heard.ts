import { familyOf, type Family } from "@/daydream/families"
import { letters } from "@/daydream/measure"
import { clipped, partsOf } from "@/daydream/words"

export type HeardWord = { readonly word: string; readonly family: Family }

type RawWord = { readonly word: string; readonly open: boolean }

const small = new Set(
  (
    "a an the and or of in on for to with our we us my your you i it its is are be was were this that these those as at by from " +
    "into about so but if not should would could can will do does did has have had me him her his she he they them their all more " +
    "very just than then too one no yes im we're it's i'm make making made create want need please deck slide slides presentation " +
    "powerpoint get got new some any out over per via let let's give show"
  ).split(" "),
)

const beginsSmall = (word: string): boolean => [...small].some((each) => each.length < 7 && each.startsWith(word))

const beyondLatin = /[^\u0000-\u024f\u1e00-\u1eff]/
const wordShape = /[\p{L}\p{N}$€£¥][\p{L}\p{N}\p{M}'’&.,\-%$€£]*/gu

function wordsIn(text: string): readonly RawWord[] {
  return [...text.matchAll(wordShape)].flatMap(({ 0: match, index }) => {
    const word = match.replace(/[.,'’\-&]+$/, "")
    const cut = match.length - word.length
    return partsOf(word)
      .filter(({ isWord }) => isWord)
      .map((part) => ({
        word: clipped(part.text),
        open: index + part.index + part.text.length + cut === text.length,
      }))
  })
}

const drawsTwice = new Set<Family>(["type", "number", "map", "question"])

export function heardWords(text: string, finished: boolean): readonly HeardWord[] {
  const seen = new Set<Family>()
  return wordsIn(text).flatMap(({ word, open }) => {
    const key = word.toLowerCase()
    if (small.has(key)) return []
    const family = familyOf(word)
    const settled = !open || finished || family === "number" || beyondLatin.test(word)
    if (!settled && (letters(word).length < 3 || beginsSmall(key))) return []
    const repeated = seen.has(family) && !drawsTwice.has(family)
    seen.add(family)
    return [{ word, family: repeated ? "type" : family }]
  })
}
