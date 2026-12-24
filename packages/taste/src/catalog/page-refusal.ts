import type { ProductSize } from "@airdesign/doom"

import { BlockPropertyError } from "../tree/index.js"
import type { definitions } from "./block-list.js"
import { scalesFor } from "./page-scale.js"

type Definition = (typeof definitions)[number]

const quoted = /("(?:[^"\\]|\\.)*")/u
const pixels =
  /\d+(?:\.\d+)?(?=(?: (?:by|x) \d+(?:\.\d+)?)? px\b)|(?<=\b(?:poster|slide) has )\d+(?=$|[.:;,])|(?<=\bbox\.[wh] of )\d+/gu
const unit = /(?<!\bsize )\bslide(?=s?\b)/gu
const touched = /slide|\d px\b/u

function wordsIn(value: unknown): readonly string[] {
  if (typeof value === "string") return touched.test(value) ? [value] : []
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(wordsIn) : []
}

const oursIn = (note: string, scale: number) =>
  note.replace(pixels, (size) => (scale === 1 ? size : String(Math.ceil(Number(size) * scale)))).replace(unit, "page")

function around(note: string, theirs: readonly string[], scale: number): string {
  const [first, ...rest] = theirs
  if (first === undefined) return oursIn(note, scale)
  return note
    .split(first)
    .map((part) => around(part, rest, scale))
    .join(first)
}

export function pageWords(note: string, given: unknown, scale: number): string {
  const theirs = wordsIn(given).toSorted((a, b) => b.length - a.length)
  return note
    .split(quoted)
    .map((part, at) => (at % 2 === 1 ? part : around(part, theirs, scale)))
    .join("")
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
