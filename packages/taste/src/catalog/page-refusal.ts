import type { ProductSize } from "@airdesign/doom"

import { BlockPropertyError, counts, seen } from "../tree/index.js"
import type { definitions } from "./block-list.js"
import { scalesFor } from "./page-scale.js"

type Definition = (typeof definitions)[number]

const ours =
  /(?<!\\)"(?:[^"\\]|\\.)*"|(?<![\d.])\d+(?:\.\d+)?(?=(?: (?:by|x) \d+(?:\.\d+)?)? px\b)|(?<=\b(?:poster|slide) has )\d+(?=$|[.:;,])|(?<=\bbox\.[wh] of )\d+|(?<!\b(?:size|property) )\bslide(?=s?\b)/gu
const touched = /slide|\d px\b/u
const bare = /^(?:slides?|\d+(?:\.\d+)? px)$/u
const { beyond } = counts({ beyond: 6 })

function wordsIn(value: unknown): readonly string[] {
  if (typeof value === "string")
    return touched.test(value) && !bare.test(value) ? [value, seen(value.trim().replace(/\s+/gu, " "))] : []
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(wordsIn) : []
}

function isTheirs(note: string, at: number, word: string, theirs: readonly string[]): boolean {
  return theirs.some((text) => {
    for (let from = text.indexOf(word); from !== -1; from = text.indexOf(word, from + 1)) {
      const upTo = from + word.length + (from === 0 ? beyond : 0)
      if (from <= at && note.startsWith(text.slice(0, upTo), at - from)) return true
    }
    return false
  })
}

export function pageWords(note: string, given: unknown, scale: number): string {
  const theirs = [...new Set(wordsIn(given))]
  return note.replace(ours, (word, at: number) => {
    if (word.startsWith('"') || isTheirs(note, at, word, theirs)) return word
    if (word === "slide") return "page"
    return scale === 1 ? word : String(Math.ceil(Number(word) * scale))
  })
}

export const wordsFor = (size: ProductSize, note: string) => (size.product === "page" ? pageWords(note, {}, 1) : note)

export function refusedOnPage<T>(definition: Definition, size: ProductSize, given: unknown, draw: () => T): T {
  try {
    return draw()
  } catch (error) {
    if (size.product !== "page" || !(error instanceof BlockPropertyError)) throw error
    const scale = scalesFor(definition, size).at(-1) ?? 1
    throw error.reworded(pageWords(error.message, given, scale), scale)
  }
}
