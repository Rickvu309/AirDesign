import { distanceTo, grown, partsOf } from "./holes.ts"
import { cubic, resample, shrinkOrGrow } from "./resample.ts"

export type Picture = { readonly rgb: Uint8Array; readonly width: number; readonly height: number }

export const eraseSide = 512
const grow = 4
const feather = 4
const room = 1.7

export type Fill = (image: Float32Array, hole: Float32Array) => Promise<Float32Array>

const planes = (rgb: Uint8Array | Uint8ClampedArray): Float32Array => {
  const each = rgb.length / 3
  const out = new Float32Array(rgb.length)
  for (let at = 0; at < each; at += 1)
    for (let channel = 0; channel < 3; channel += 1) out[channel * each + at] = rgb[at * 3 + channel]! / 255
  return out
}

const interleaved = (filled: Float32Array): Float32Array => {
  const each = filled.length / 3
  const out = new Float32Array(filled.length)
  for (let at = 0; at < each; at += 1)
    for (let channel = 0; channel < 3; channel += 1)
      out[at * 3 + channel] = Math.min(255, Math.max(0, filled[channel * each + at]!))
  return out
}

const mirrored = (at: number, size: number): number => {
  const turn = at % (size * 2)
  return turn < size ? turn : size * 2 - 1 - turn
}

const within = (value: number, most: number): number => Math.max(0, Math.min(most, value))

export async function erase({ rgb, width, height }: Picture, mask: Uint8Array, fill: Fill): Promise<Uint8Array> {
  const out = Uint8Array.from(rgb)
  const hole = grown(
    mask.map((value) => (value > 127 ? 1 : 0)),
    width,
    height,
    grow,
  )
  const far = distanceTo(hole, width, height)
  const gap = Math.max(2 * feather + 3, Math.floor(Math.min(width, height) / 40)) | 1
  const { labels, parts } = partsOf(hole, width, height, gap)
  for (const [index, part] of parts.entries()) {
    const wanted = Math.max(eraseSide, Math.floor(Math.max(part.width, part.height) * room))
    const longest = Math.min(wanted, Math.max(width, height))
    const wide = Math.min(longest, width)
    const high = Math.min(longest, height)
    const side = Math.max(wide, high)
    const left = within(part.x + Math.floor(part.width / 2) - Math.floor(wide / 2), width - wide)
    const top = within(part.y + Math.floor(part.height / 2) - Math.floor(high / 2), height - high)
    const square = new Uint8Array(side * side * 3)
    const covered = new Float32Array(side * side)
    for (let y = 0; y < side; y += 1)
      for (let x = 0; x < side; x += 1) {
        const from = (top + mirrored(y, high)) * width + left + mirrored(x, wide)
        const to = y * side + x
        for (let channel = 0; channel < 3; channel += 1) square[to * 3 + channel] = out[from * 3 + channel]!
        if (x < wide && y < high) covered[to] = hole[from]!
      }
    const shape = { width: side, height: side }
    const shrink = shrinkOrGrow(side, eraseSide)
    const small = resample(square, { ...shape, channels: 3 }, shrink, shrink, Uint8ClampedArray)
    const smallHole = resample(covered, { ...shape, channels: 1 }, shrink, shrink, Float32Array)
    const filled = interleaved(
      await fill(
        planes(small),
        smallHole.map((value) => (value > 0 ? 1 : 0)),
      ),
    )
    const back = cubic(eraseSide, side)
    const got = resample(filled, { width: eraseSide, height: eraseSide, channels: 3 }, back, back, Float32Array)
    for (let y = 0; y < high; y += 1)
      for (let x = 0; x < wide; x += 1) {
        const at = (top + y) * width + left + x
        if (labels[at] !== index + 1 || far[at]! > feather) continue
        const share = 1 - far[at]! / (feather + 1)
        for (let channel = 0; channel < 3; channel += 1) {
          const mixed = out[at * 3 + channel]! * (1 - share) + got[(y * side + x) * 3 + channel]! * share
          out[at * 3 + channel] = Math.round(within(mixed, 255))
        }
      }
  }
  return out
}
