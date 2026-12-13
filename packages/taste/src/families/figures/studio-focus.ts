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

function dilate(field: Float32Array, wide: number, tall: number, reach: number) {
  const longest = Math.max(wide, tall)
  const ahead = new Float32Array(longest),
    behind = new Float32Array(longest),
    line = new Float32Array(longest)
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
  for (let row = 0; row < tall; row++) run(wide, row * wide, 1)
  for (let col = 0; col < wide; col++) run(tall, col, wide)
}

function smooth(planes: Float32Array, wide: number, tall: number, bloom: number) {
  const line = new Float32Array(Math.max(wide, tall) * blur.channels)
  const sum = new Float64Array(blur.channels)
  const share = 1 / (2 * bloom + 1)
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
    for (let k = -bloom; k <= bloom; k++) {
      const at = Math.min(count - 1, Math.max(0, k)) * blur.channels
      for (let c = 0; c < blur.channels; c++) sum[c] = sum[c]! + line[at + c]!
    }
    for (let k = 0; k < count; k++) {
      const to = (start + k * step) * blur.channels
      const enter = Math.min(count - 1, k + bloom + 1) * blur.channels,
        leave = Math.max(0, k - bloom) * blur.channels
      for (let c = 0; c < blur.channels; c++) {
        planes[to + c] = sum[c]! * share
        sum[c] = sum[c]! + line[enter + c]! - line[leave + c]!
      }
    }
  }
  for (let round = 0; round < blur.rounds; round++) {
    for (let row = 0; row < tall; row++) run(wide, row * wide, 1)
    for (let col = 0; col < wide; col++) run(tall, col, wide)
  }
}

export function defocus(bitmap: Raster, pass: Pass, lens: Lens) {
  if (!lens.pupil || lens.focus === undefined) return
  const { width: wide, height: tall, pixels } = bitmap
  const { width: sourceWide, height: sourceTall } = pass
  const { depth, ids, front, glassDepth } = pass
  const count = wide * tall
  const scale = (pass.scale * wide) / sourceWide
  const source = new Uint32Array(count)
  for (let down = 0, i = 0; down < tall; down++) {
    const row = Math.min(sourceTall - 1, Math.floor(((down + blur.half) * sourceTall) / tall)) * sourceWide
    for (let across = 0; across < wide; across++, i++)
      source[i] = row + Math.min(sourceWide - 1, Math.floor(((across + blur.half) * sourceWide) / wide))
  }
  const sharpAt = lens.distance - (lens.focus - lens.center[2])
  const own = new Float32Array(count),
    near = new Float32Array(count),
    any = new Float32Array(count)
  const widest = Math.max(wide, tall) * blur.widest
  let most = 0
  const solid = new Uint8Array(count)
  for (let i = 0; i < count; i++) {
    const at = source[i]!
    const d = ids[at] ? depth[at]! : front[at] ? glassDepth[at]! : undefined
    if (d === undefined) continue
    solid[i] = 1
    const away = lens.distance - (d - lens.center[2])
    const bloom = Math.min(
      widest,
      ((lens.pupil * Math.abs(away - sharpAt)) / away) * (lens.distance / sharpAt) * scale * blur.half,
    )
    own[i] = bloom
    any[i] = bloom
    if (away < sharpAt) near[i] = bloom
    if (bloom > most) most = bloom
  }
  if (most < blur.least) return
  const reach = Math.ceil(most)
  dilate(near, wide, tall, reach)
  dilate(any, wide, tall, reach)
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
      const share = Math.max(0, 1 - Math.abs(position[i]! - step))
      if (!share) continue
      for (let c = 0; c < blur.channels; c++)
        total[i * blur.channels + c] = total[i * blur.channels + c]! + share * level[i * blur.channels + c]!
    }
  }
  gather(0)
  let reached = 0
  for (let step = 1; step <= blur.levels; step++) {
    const bloom = most * (step / blur.levels) ** 2
    const added = Math.round(Math.sqrt(bloom * bloom - reached * reached) * blur.spread)
    if (added) smooth(level, wide, tall, added)
    reached = bloom
    gather(step)
  }
  for (let i = 0; i < count; i++) {
    const alpha = total[i * blur.channels + blur.alpha]!
    for (let c = 0; c < blur.alpha; c++)
      pixels[i * blur.channels + c] = alpha > 0 ? total[i * blur.channels + c]! / alpha : 0
    pixels[i * blur.channels + blur.alpha] = alpha * blur.max
  }
}
