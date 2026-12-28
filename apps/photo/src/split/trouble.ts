import type { Ink } from "./ink.ts"
import { type Bitmap, middleOf } from "./kinds.ts"

export type Trouble = "angled" | "photo" | "small"

type Said = { readonly ink: Ink; readonly unsure?: boolean | undefined }

const fewest = 8
const longLine = 7
const steep = 0.02
const [grainy, busy] = [0.4, 4]
const mostEven = 0.62
const tiny = 8
const mostUnsure = 1 / 3
const every = 3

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

function evenIn({ rgb, width, height }: Bitmap): number {
  let [same, all] = [0, 0]
  for (let y = 0; y < height; y += every)
    for (let x = 0; x < width - 1; x += every) {
      const at = (y * width + x) * 3
      all += 1
      if (rgb[at] === rgb[at + 3] && rgb[at + 1] === rgb[at + 4] && rgb[at + 2] === rgb[at + 5]) same += 1
    }
  return same / all
}

export function troubleIn(picture: Bitmap, texts: readonly Said[], by = 1): Trouble | undefined {
  if (texts.length < fewest) return undefined
  const grains = texts.map(({ ink }) => grainBy(picture, ink.box)).toSorted((a, b) => a - b)
  const grain = grains[grains.length >> 2]!
  const slopes = texts.flatMap(({ ink }) => (ink.box.w > longLine * ink.box.h ? [slopeOf(ink)] : []))
  if (slopes.length > 1 && Math.abs(middleOf(slopes)) > steep) return "angled"
  if (grain > grainy && grain < busy && evenIn(picture) < mostEven) return "photo"
  if (middleOf(texts.map(({ ink }) => ink.box.h)) * by < tiny) return "small"
  const doubts = texts.filter(({ unsure }) => unsure === true).length
  return grain > grainy && doubts > mostUnsure * texts.length ? "small" : undefined
}
