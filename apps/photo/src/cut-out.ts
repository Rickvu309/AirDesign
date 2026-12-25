import type { Picture } from "./erase.ts"
import { cleanEdges } from "./foreground.ts"
import type { Box } from "./photo-wire.ts"
import { resample, shrinkOrGrow, triangle } from "./resample.ts"

export const cutOutSide = 1024
const room = 0.15
const seen = 0.5
const least = 0.0005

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
    found,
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
