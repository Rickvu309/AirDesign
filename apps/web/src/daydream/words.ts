import { letters } from "@/daydream/measure"

const longestWord = 24
const mostTitleWords = 26
const mostTitleText = 600

const withoutSpaces = /[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/
const segments = new Intl.Segmenter(undefined, { granularity: "word" })

type Part = {
  readonly text: string
  readonly index: number
  readonly isWord: boolean
}

export function clipped(word: string): string {
  const kept = letters(word.slice(0, longestWord * 4))
    .slice(0, longestWord)
    .join("")
  return kept === word ? word : `${kept}…`
}

export const partsOf = (word: string): readonly Part[] =>
  withoutSpaces.test(word)
    ? Array.from(segments.segment(word), ({ segment, index, isWordLike = false }) => ({
        text: segment,
        index,
        isWord: isWordLike,
      }))
    : [{ text: word, index: 0, isWord: true }]

function joinMarks(parts: readonly Part[]): readonly string[] {
  const joined: string[] = []
  for (const { text, isWord } of parts) {
    if (isWord || joined.length === 0) joined.push(text)
    else joined.push(joined.pop()! + text)
  }
  return joined
}

export function titleWords(text: string): readonly string[] {
  const words = text
    .trim()
    .slice(0, mostTitleText)
    .split(/\s+/)
    .flatMap((word) => joinMarks(partsOf(word)))
    .map(clipped)
  return words.length > mostTitleWords ? [...words.slice(0, mostTitleWords - 1), "…"] : words
}

export const runsOn = (before: string, after: string): boolean =>
  withoutSpaces.test(before) && withoutSpaces.test(after)
