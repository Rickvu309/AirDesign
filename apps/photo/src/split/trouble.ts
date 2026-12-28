import type { Ink } from "./ink.ts"
import { apart, type Bitmap } from "./kinds.ts"

export type Trouble = "angled" | "photo" | "small"

type Said = { readonly ink: Ink; readonly unsure?: boolean | undefined }

const fewest = 8
const longLine = 4
const manyLong = 12
const steep = 0.02
const [squeezed, busy] = [0.4, 8]
const soft = 0.62
const [tiny, low] = [8, 11]
const clearest = 0.98
const mostUnsure = 1 / 3

function slopeOf({ mask, box }: Ink): number {
  let [sumX, sumY, squares, both, count] = [0, 0, 0, 0, 0]
  for (const [at, value] of mask.entries()) {
    if (value === 0) continue
    const x = at % box.w
    const y = (at - x) / box.w
    sumX += x
    sumY += y
    squares += x * x
    both += x * y
    count += 1
  }
  return (count * both - sumX * sumY) / (count * squares - sumX * sumX)
}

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

export function troubleIn(picture: Bitmap, texts: readonly Said[], full = picture): Trouble | undefined {
  if (texts.length < fewest) return undefined
  const inks = texts.map(({ ink }) => ink)
  const by = Math.floor(full.width / picture.width)
  const sharps = inks.map((ink) => sharpIn(full, by, ink))
  const slopes = inks.filter(({ box }) => box.w > longLine * box.h).map(slopeOf)
  const isLeaning = (share: number) =>
    Math.abs(at(slopes, 0.5)) > steep && at(slopes, share) * at(slopes, 1 - share) > 0
  if (at(sharps, 0.5) < soft) return isLeaning(0.25) ? "angled" : "photo"
  if (slopes.length >= manyLong && isLeaning(0.1)) return "angled"
  const grains = inks.map(({ box }) => grainBy(picture, box))
  const heights = inks.map(({ box }) => box.h)
  const high = by * at(heights, 0.5)
  const isSqueezed = high < low && at(grains, 0.25) > squeezed && at(grains, 0.5) < busy
  const doubts = texts.filter(({ unsure }) => unsure === true).length
  return (isSqueezed || high < tiny) && doubts > mostUnsure * texts.length ? "small" : undefined
}
