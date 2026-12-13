import { counts } from "../../tree/index.js"
import type { Pass } from "./studio-depth.js"
import type { Lens } from "./studio-lens.js"
import type { Raster } from "./studio-png.js"

const blur = counts({
  widest: 0.025,
  least: 0.5,
  half: 0.5,
  levels: 4,
  rounds: 2,
  spread: 0.6,
  channels: 4,
  alpha: 3,
  max: 255,
})

function dilate(field: Float32Array, width: number, height: number, reach: number) {
  const size = Math.max(width, height)
  const ahead = new Float32Array(size),
    behind = new Float32Array(size),
    line = new Float32Array(size)
  const run = (count: number, start: number, step: number) => {
    const block = 2 * reach + 1
    for (let k = 0; k < count; k++) line[k] = field[start + k * step]!
    for (let k = 0; k < count; k++) ahead[k] = k % block === 0 ? line[k]! : Math.max(ahead[k - 1]!, line[k]!)
    for (let k = count - 1; k >= 0; k--)
      behind[k] = k === count - 1 || (k + 1) % block === 0 ? line[k]! : Math.max(behind[k + 1]!, line[k]!)
    for (let k = 0; k < count; k++) {
      const low = Math.max(0, k - reach),
        high = Math.min(count - 1, k + reach)
      field[start + k * step] = Math.max(behind[low]!, ahead[high]!)
    }
  }
  for (let row = 0; row < height; row++) run(width, row * width, 1)
  for (let col = 0; col < width; col++) run(height, col, width)
}

function smooth(planes: Float32Array, width: number, height: number, radius: number) {
  const line = new Float32Array(Math.max(width, height) * blur.channels)
  const sum = new Float64Array(blur.channels)
  const share = 1 / (2 * radius + 1)
  const run = (count: number, start: number, step: number) => {
    let empty = true
    for (let k = 0; k < count; k++) {
      const from = (start + k * step) * blur.channels
      for (let c = 0; c < blur.channels; c++) {
        const value = planes[from + c]!
        line[k * blur.channels + c] = value
        if (value) empty = false
      }
    }
    if (empty) return
    sum.fill(0)
    for (let k = -radius; k <= radius; k++) {
      const at = Math.min(count - 1, Math.max(0, k)) * blur.channels
      for (let c = 0; c < blur.channels; c++) sum[c] = sum[c]! + line[at + c]!
    }
    for (let k = 0; k < count; k++) {
      const to = (start + k * step) * blur.channels
      const enter = Math.min(count - 1, k + radius + 1) * blur.channels,
        leave = Math.max(0, k - radius) * blur.channels
      for (let c = 0; c < blur.channels; c++) {
        planes[to + c] = sum[c]! * share
        sum[c] = sum[c]! + line[enter + c]! - line[leave + c]!
      }
    }
  }
  for (let round = 0; round < blur.rounds; round++) {
    for (let row = 0; row < height; row++) run(width, row * width, 1)
    for (let col = 0; col < width; col++) run(height, col, width)
  }
}

export function defocus(bitmap: Raster, pass: Pass, lens: Lens) {
  if (!lens.pupil || lens.focus === undefined) return
  const { width, height, pixels } = bitmap
  const { depth, ids, front, glassDepth } = pass
  const count = width * height
  const scale = (pass.scale * width) / pass.width
  const source = new Uint32Array(count)
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.min(pass.height - 1, Math.floor(((y + blur.half) * pass.height) / height)) * pass.width
    for (let x = 0; x < width; x++, i++)
      source[i] = row + Math.min(pass.width - 1, Math.floor(((x + blur.half) * pass.width) / width))
  }
  const sharpAt = lens.distance - (lens.focus - lens.center[2])
  const own = new Float32Array(count),
    near = new Float32Array(count),
    any = new Float32Array(count)
  const widest = Math.max(width, height) * blur.widest
  let most = 0
  const solid = new Uint8Array(count)
  for (let i = 0; i < count; i++) {
    const at = source[i]!
    const d = ids[at] ? depth[at]! : front[at] ? glassDepth[at]! : undefined
    if (d === undefined) continue
    solid[i] = 1
    const away = lens.distance - (d - lens.center[2])
    const radius = Math.min(
      widest,
      ((lens.pupil * Math.abs(away - sharpAt)) / away) * (lens.distance / sharpAt) * scale * blur.half,
    )
    own[i] = radius
    any[i] = radius
    if (away < sharpAt) near[i] = radius
    if (radius > most) most = radius
  }
  if (most < blur.least) return
  const reach = Math.ceil(most)
  dilate(near, width, height, reach)
  dilate(any, width, height, reach)
  const level = new Float32Array(count * blur.channels)
  for (let i = 0; i < count; i++) {
    const alpha = pixels[i * blur.channels + blur.alpha]! / blur.max
    for (let c = 0; c < blur.alpha; c++) level[i * blur.channels + c] = pixels[i * blur.channels + c]! * alpha
    level[i * blur.channels + blur.alpha] = alpha
  }
  const position = new Float32Array(count)
  for (let i = 0; i < count; i++)
    position[i] = Math.sqrt((solid[i] ? Math.max(own[i]!, near[i]!) : any[i]!) / most) * blur.levels
  const total = new Float32Array(count * blur.channels)
  const gather = (step: number) => {
    for (let i = 0; i < count; i++) {
      const weight = Math.max(0, 1 - Math.abs(position[i]! - step))
      if (!weight) continue
      for (let c = 0; c < blur.channels; c++)
        total[i * blur.channels + c] = total[i * blur.channels + c]! + weight * level[i * blur.channels + c]!
    }
  }
  gather(0)
  let reached = 0
  for (let step = 1; step <= blur.levels; step++) {
    const radius = most * (step / blur.levels) ** 2
    const added = Math.round(Math.sqrt(radius * radius - reached * reached) * blur.spread)
    if (added) smooth(level, width, height, added)
    reached = radius
    gather(step)
  }
  for (let i = 0; i < count; i++) {
    const alpha = total[i * blur.channels + blur.alpha]!
    for (let c = 0; c < blur.alpha; c++)
      pixels[i * blur.channels + c] = alpha > 0 ? total[i * blur.channels + c]! / alpha : 0
    pixels[i * blur.channels + blur.alpha] = alpha * blur.max
  }
}
