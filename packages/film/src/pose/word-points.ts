import { clamp } from "./numbers.js"

export type WordPoint = { readonly x: number; readonly y: number; readonly step: number }

const letterHeight = 220
const lineHeight = letterHeight * 0.8
const held = new Map<string, readonly WordPoint[]>()

export const wordFace = "film-word"

function linesFor(text: string, narrow: boolean): string[] {
  if (!narrow || text.length <= 2) return [text]
  if (text.includes(" ")) return text.split(" ")
  const half = Math.ceil(text.length / 2)
  return [text.slice(0, half), text.slice(half)]
}

export function pointsInWord(text: string, count: number, ratio: number, tall: number): readonly WordPoint[] {
  const narrow = ratio < 0.8
  const key = [text, count, narrow, tall.toFixed(2)].join("|")
  const found = held.get(key)
  if (found !== undefined) return found
  const up = clamp(tall * 0.95, 0.5, 0.95)
  const across = 0.72 / up
  const lines = linesFor(text, narrow)
  const canvas = new OffscreenCanvas(8, 8)
  const pen = canvas.getContext("2d", { willReadFrequently: true })!
  const font = `900 ${letterHeight}px ${wordFace}, sans-serif`
  pen.font = font
  canvas.width = Math.ceil(Math.max(20, ...lines.map((line) => pen.measureText(line).width))) + 8
  canvas.height = Math.ceil(lineHeight * lines.length)
  const { width, height } = canvas
  pen.font = font
  pen.textAlign = "center"
  lines.forEach((line, at) => pen.fillText(line, width / 2, letterHeight * 0.745 + at * lineHeight))
  const pixels = pen.getImageData(0, 0, width, height).data
  const inked = (x: number, y: number) => pixels[(Math.floor(y) * width + Math.floor(x)) * 4 + 3]! > 120
  let area = 0
  for (let at = 3; at < pixels.length; at += 4) if (pixels[at]! > 120) area++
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
  if (held.size > 40) held.clear()
  held.set(key, points)
  return points
}
