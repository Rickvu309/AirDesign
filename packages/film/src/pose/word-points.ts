import { pathOf } from "../letters/flat.js"
import type { Letters, Line } from "../letters/letters.js"
import { clamp } from "./numbers.js"

export type WordPoint = { readonly x: number; readonly y: number; readonly step: number }

const capital = 156
const lineHeight = capital * 1.13
const reach = { over: 0.4, under: 0.3 }
const held = new WeakMap<Letters, Map<string, readonly WordPoint[]>>()

function linesFor(text: string, narrow: boolean): string[] {
  if (!narrow || text.length <= 2) return [text]
  if (text.includes(" ")) return text.split(" ")
  const half = Math.ceil(text.length / 2)
  return [text.slice(0, half), text.slice(half)]
}

function write(pen: OffscreenCanvasRenderingContext2D, { glyphs, wide }: Line, middle: number, foot: number) {
  for (const glyph of glyphs) {
    pen.setTransform(capital, 0, 0, -capital, middle + (glyph.from - wide / 2) * capital, foot)
    pen.fill(pathOf(glyph))
  }
}

export function pointsInWord(
  letters: Letters | null,
  text: string,
  count: number,
  ratio: number,
  tall: number,
): readonly WordPoint[] {
  if (letters === null) return []
  const narrow = ratio < 0.8
  const key = [text, count, narrow, tall.toFixed(2)].join("|")
  const known = held.get(letters) ?? new Map<string, readonly WordPoint[]>()
  held.set(letters, known)
  const found = known.get(key)
  if (found !== undefined) return found
  const up = clamp(tall * 0.95, 0.5, 0.95)
  const across = 0.72 / up
  const lines = linesFor(text, narrow).map((line) => letters.line(line))
  const canvas = new OffscreenCanvas(8, 8)
  const pen = canvas.getContext("2d", { willReadFrequently: true })!
  canvas.width = Math.ceil(Math.max(20, ...lines.map(({ wide }) => wide * capital))) + 8
  canvas.height = Math.ceil(lineHeight * (lines.length - 1) + capital * (1 + reach.over + reach.under))
  const { width, height } = canvas
  for (const [at, line] of lines.entries()) write(pen, line, width / 2, capital * (1 + reach.over) + at * lineHeight)
  const pixels = pen.getImageData(0, 0, width, height).data
  const inked = (x: number, y: number) => pixels[(Math.floor(y) * width + Math.floor(x)) * 4 + 3]! > 120
  let area = 0
  for (let at = 3; at < pixels.length; at += 4) if (pixels[at]! > 120) area++
  if (area === 0) return []
  let step = Math.sqrt(area / Math.max(1, count) / 0.72)
  let spots: WordPoint[] = []
  for (let round = 0; round < 14; round++) {
    spots = []
    const down = step * up
    const along = step * across
    for (let y = down * 0.7, row = 0; y < height; y += down, row++)
      for (let x = along * (row % 2 ? 0.75 : 0.25); x < width; x += along)
        if (inked(x, y)) spots.push({ x, y, step: along })
    const filled = Math.sqrt(spots.length / count)
    if (spots.length > count) step *= Math.max(1.01, filled)
    else if (spots.length < count * 0.94) step *= Math.min(0.995, filled + 0.02)
    else break
  }
  const scale = (narrow ? 8.4 : 13) / width
  const points = spots.map(({ x, y, step: gap }) => ({
    x: (x - width / 2) * scale,
    y: (height / 2 - y) * scale,
    step: gap * scale,
  }))
  if (known.size > 40) known.clear()
  known.set(key, points)
  return points
}
