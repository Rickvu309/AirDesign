import type { Look } from "@/daydream/looks"

export const clamp = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value))

export const capital = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1)

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" })

export const letters = (text: string): readonly string[] =>
  Array.from(graphemes.segment(text), ({ segment }) => segment)

const joiningScript = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff]/

export const pieces = (text: string): readonly string[] => (joiningScript.test(text) ? [text] : letters(text))

export const staysWhole = (text: string): boolean => joiningScript.test(text)

export function seeded(text: string): () => number {
  let hash = 2166136261
  for (const each of text) hash = Math.imul(hash ^ (each.codePointAt(0) ?? 0), 16777619)
  return () => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507)
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909)
    hash ^= hash >>> 16
    return (hash >>> 0) / 4294967296
  }
}

const widths = new Map<string, number>()
const mostWidths = 2000
let pen: CanvasRenderingContext2D | null | undefined

export const forgetWidths = (): void => widths.clear()

export function widthOf(text: string, look: Look): number {
  const face = `${look.italic ? "italic " : ""}${String(look.weight)} 100px ${look.font}`
  const key = `${face}|${String(look.tracking)}|${text}`
  let width = widths.get(key)
  if (width === undefined) {
    pen ??= document.createElement("canvas").getContext("2d")
    if (pen !== null) pen.font = face
    const tracked = letters(text).length * look.tracking * 100
    width = Math.max(1, (pen?.measureText(text).width ?? text.length * 56) + tracked)
    if (widths.size >= mostWidths) widths.clear()
    widths.set(key, width)
  }
  return width
}

export function breakLines(words: readonly string[], look: Look, size: number, most: number): number[][] {
  const space = widthOf("n n", look) - widthOf("nn", look)
  const lines: number[][] = [[]]
  let x = 0
  words.forEach((word, index) => {
    const width = (widthOf(word, look) * size) / 100
    if (lines.at(-1)!.length > 0 && x + width > most) {
      lines.push([])
      x = 0
    }
    lines.at(-1)!.push(index)
    x += width + (space * size) / 100
  })
  return lines
}

type Room = { readonly width: number; readonly height: number; readonly most: number; readonly least?: number }

export function fitText(text: string, look: Look, { width, height, most, least = 15 }: Room): number {
  const words = text.split(/\s+/)
  const widest = (width / Math.max(...words.map((word) => widthOf(word, look)))) * 97
  let size = Math.min(most, widest)
  while (size > least && breakLines(words, look, size, width * 0.97).length * size * look.leading > height) size -= 1
  return Math.max(size, Math.min(least, widest))
}

export const sizeFor = (text: string, look: Look, width: number, most: number): number =>
  Math.min((width / widthOf(text, look)) * 100, most)

export const readsLeftward = (word: string): boolean => /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(word)
