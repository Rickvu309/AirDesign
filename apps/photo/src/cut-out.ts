import type { Picture } from "./erase.ts"
import { cleanEdges } from "./foreground.ts"
import { partsOf } from "./holes.ts"
import type { Box } from "./photo-wire.ts"
import { resample, shrinkOrGrow, triangle } from "./resample.ts"

export const cutOutSide = 1024
const room = 0.15
const seen = 0.5
const least = 0.0005
const faint = 0.02

export type Matte = (image: Uint8ClampedArray) => Promise<Float32Array>

type Region = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

function regionOf({ width, height }: Picture, box: Box | undefined): Region {
  if (box === undefined) return { x: 0, y: 0, width, height }
  const span = (from: number, size: number, full: number) => {
    const start = Math.max(0, Math.floor((from - size * room) * full))
    const end = Math.min(full, Math.ceil((from + size * (1 + room)) * full))
    return [start, Math.max(1, end - start)] as const
  }
  const [x, wide] = span(box.x, box.w, width)
  const [y, high] = span(box.y, box.h, height)
  return { x, y, width: wide, height: high }
}

function cropped({ rgb, width }: Picture, region: Region): Uint8Array {
  if (region.width === width) return rgb.subarray(region.y * width * 3, (region.y + region.height) * width * 3)
  const out = new Uint8Array(region.width * region.height * 3)
  for (let y = 0; y < region.height; y += 1) {
    const from = ((region.y + y) * width + region.x) * 3
    out.set(rgb.subarray(from, from + region.width * 3), y * region.width * 3)
  }
  return out
}

function dropNeighbours(found: Float32Array, { width, height }: Picture, region: Region, box: Box) {
  const inside = (at: number, from: number, size: number, start: number, length: number, full: number) => {
    const place = (start + ((at + 0.5) / cutOutSide) * length) / full
    return place >= from && place <= from + size
  }
  const shown = Uint8Array.from(found, (value) => (value > faint ? 1 : 0))
  const { labels, parts } = partsOf(shown, cutOutSide, cutOutSide, 0)
  const [all, held] = [new Float64Array(parts.length + 1), new Float64Array(parts.length + 1)]
  for (let y = 0; y < cutOutSide; y += 1) {
    const row = inside(y, box.y, box.h, region.y, region.height, height)
    for (let x = 0; x < cutOutSide; x += 1) {
      const at = y * cutOutSide + x
      all[labels[at]!]! += found[at]!
      if (row && inside(x, box.x, box.w, region.x, region.width, width)) held[labels[at]!]! += found[at]!
    }
  }
  const main = held.indexOf(Math.max(...held.subarray(1)))
  const torn = parts.map(
    (part) =>
      (part.x === 0 && region.x > 0) ||
      (part.y === 0 && region.y > 0) ||
      (part.x + part.width === cutOutSide && region.x + region.width < width) ||
      (part.y + part.height === cutOutSide && region.y + region.height < height),
  )
  return found.map((value, at) => {
    const label = labels[at]!
    return label !== main && (held[label]! * 2 < all[label]! || torn[label - 1] === true) ? 0 : value
  })
}

export async function cutOut(
  picture: Picture,
  opacity: Uint8Array | undefined,
  box: Box | undefined,
  matte: Matte,
): Promise<Uint8Array | undefined> {
  const region = regionOf(picture, box)
  const rgb = cropped(picture, region)
  const across = triangle(region.width, cutOutSide)
  const down = triangle(region.height, cutOutSide)
  const found = await matte(resample(rgb, { ...region, channels: 3 }, across, down, Uint8ClampedArray))
  const alpha = resample(
    box === undefined ? found : dropNeighbours(found, picture, region, box),
    { width: cutOutSide, height: cutOutSide, channels: 1 },
    shrinkOrGrow(cutOutSide, region.width),
    shrinkOrGrow(cutOutSide, region.height),
    Float32Array,
  )
  let count = 0
  for (let at = 0; at < alpha.length; at += 1) {
    const value = Math.min(1, Math.max(0, alpha[at]!))
    alpha[at] = value
    if (value > seen) count += 1
  }
  if (count < alpha.length * least) return undefined
  const clean = cleanEdges(rgb, alpha, region)
  const out = new Uint8Array(picture.width * picture.height * 4)
  for (let y = 0; y < region.height; y += 1)
    for (let x = 0; x < region.width; x += 1) {
      const from = y * region.width + x
      const at = (region.y + y) * picture.width + region.x + x
      out[at * 4] = clean[from * 3]!
      out[at * 4 + 1] = clean[from * 3 + 1]!
      out[at * 4 + 2] = clean[from * 3 + 2]!
      out[at * 4 + 3] = Math.round(alpha[from]! * (opacity?.[at] ?? 255))
    }
  return out
}
