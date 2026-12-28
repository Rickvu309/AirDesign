import type { Ink } from "./ink.ts"
import { apart, type Bitmap, type Box } from "./kinds.ts"
import type { Found } from "./words.ts"

export type Trouble = "angled" | "photo" | "small"

type Said = { readonly ink: Ink; readonly unsure?: boolean | undefined }
type Read = { readonly texts: readonly Said[]; readonly lines: readonly Found[] }

const fewest = 8
const steep = 0.02
const [squeezed, busy] = [0.4, 8]
const soft = 0.62
const softLine = 0.57
const [tiny, low] = [8, 11]
const clearest = 0.98
const mostUnsure = 1 / 3

function grainBy({ rgb, width, height }: Bitmap, { x, y, w, h }: Ink["box"]): number {
  const by = Math.max(2, Math.round(h * 0.3))
  let [sum, count] = [0, 0]
  for (const row of [y - by, y + h - 1 + by]) {
    if (row < 0 || row >= height) continue
    for (let at = (row * width + x) * 3; at < (row * width + Math.min(width, x + w) - 1) * 3; at += 3) {
      sum += Math.abs(rgb[at]! - rgb[at + 3]!)
      count += 1
    }
  }
  return count === 0 ? 0 : sum / count
}

function sharpIn({ rgb, width }: Bitmap, by: number, { box: small, colour, behind }: Ink): number {
  const box = { x: small.x * by, y: small.y * by, w: small.w * by, h: small.h * by }
  const steps: number[] = []
  for (let y = box.y; y < box.y + box.h; y += 1)
    for (let x = Math.max(1, box.x); x < box.x + box.w; x += 1) {
      const at = (y * width + x) * 3
      steps.push(apart(rgb, at, rgb, at - 3))
    }
  steps.sort((a, b) => a - b)
  return steps[Math.floor(clearest * (steps.length - 1))]! / Math.max(1, apart(colour, 0, behind, 0))
}

const at = (values: readonly number[], share: number) =>
  values.toSorted((a, b) => a - b)[Math.floor(share * (values.length - 1))] ?? 0

function sharpestIn({ rgb, width, height }: Bitmap, { x, y, w, h }: Box): number {
  const [steps, greens]: [number[], number[]] = [[], []]
  for (let row = Math.floor(y); row < Math.min(height, y + h); row += 1)
    for (let column = Math.max(1, Math.floor(x)); column < Math.min(width, x + w); column += 1) {
      const cell = (row * width + column) * 3
      steps.push(apart(rgb, cell, rgb, cell - 3))
      greens.push(rgb[cell + 1]!)
    }
  return at(steps, clearest) / Math.max(1, at(greens, 0.99) - at(greens, 0.01))
}

function isLeaning(picture: Bitmap, lines: readonly Found[]): boolean {
  const long = lines.filter(({ lean }) => lean !== undefined)
  const leans = long.map(({ lean }) => lean!)
  if (long.length < fewest || Math.abs(at(leans, 0.5)) <= steep || at(leans, 0.25) * at(leans, 0.75) <= 0) return false
  const sharps = long.map((line) => sharpestIn(picture, line))
  return at(sharps, 0.5) < softLine
}

export function troubleIn(picture: Bitmap, { texts, lines }: Read, full = picture): Trouble | undefined {
  if (isLeaning(picture, lines)) return "angled"
  if (texts.length < fewest) return undefined
  const inks = texts.map(({ ink }) => ink)
  const by = Math.floor(full.width / picture.width)
  const sharps = inks.map((ink) => sharpIn(full, by, ink))
  if (at(sharps, 0.5) < soft) return "photo"
  const grains = inks.map(({ box }) => grainBy(picture, box))
  const heights = inks.map(({ box }) => box.h)
  const high = by * at(heights, 0.5)
  const isSqueezed = high < low && at(grains, 0.25) > squeezed && at(grains, 0.5) < busy
  const doubts = texts.filter(({ unsure }) => unsure === true).length
  return (isSqueezed || high < tiny) && doubts > mostUnsure * texts.length ? "small" : undefined
}
