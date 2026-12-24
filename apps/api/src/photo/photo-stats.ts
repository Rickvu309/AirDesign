import { hueOf, labOf, linear, luminance } from "./photo-color.js"
import type { Pixels } from "./photo-pixels.js"

export type Tint = readonly [number, number]

export type PhotoStats = {
  readonly p005: number
  readonly p05: number
  readonly p25: number
  readonly p50: number
  readonly p75: number
  readonly p95: number
  readonly p995: number
  readonly topChroma: number
  readonly meanChroma: number
  readonly dark: number
  readonly lit: number
  readonly neutral: number
  readonly neutralSpread: number
  readonly neutralLight: number
  readonly neutralTint: Tint
  readonly greyTint: Tint
  readonly plain: number
}

export function quantiles(values: ArrayLike<number>, weights: ArrayLike<number>, at: readonly number[]): number[] {
  const order = Uint32Array.from({ length: values.length }, (_, index) => index).sort((a, b) => values[a]! - values[b]!)
  const sums = new Float64Array(order.length)
  let sum = 0
  for (let index = 0; index < order.length; index += 1) sums[index] = sum += weights[order[index]!]!
  return at.map((share) => {
    const wanted = share * sum
    let low = 0
    let high = sums.length - 1
    if (wanted <= sums[0]!) return values[order[0]!]!
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (sums[middle]! <= wanted) low = middle
      else high = middle
    }
    const from = values[order[low]!]!
    const gap = sums[high]! - sums[low]!
    return gap === 0 ? from : from + ((values[order[high]!]! - from) * (wanted - sums[low]!)) / gap
  })
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

const fewest = 30
const clipped = 0.985

export function statsOf({ data, width, height }: Pixels): PhotoStats {
  const count = width * height
  const weights = new Float64Array(count)
  const light = new Float64Array(count)
  const as = new Float64Array(count)
  const bs = new Float64Array(count)
  const chroma = new Float64Array(count)
  let total = 0
  for (let at = 0; at < count; at += 1) total += weights[at] = data[at * 4 + 3]! / 255 + 1e-6
  const neutrals: number[] = []
  const powers = [0, 0, 0]
  let unclipped = 0
  let meanChroma = 0
  let dark = 0
  let lit = 0
  let neutral = 0
  for (let at = 0; at < count; at += 1) {
    const weight = (weights[at]! /= total)
    const r = data[at * 4]! / 255
    const g = data[at * 4 + 1]! / 255
    const b = data[at * 4 + 2]! / 255
    const lines = [linear(r), linear(g), linear(b)] as const
    const [l, x, y] = labOf(...lines)
    const c = Math.hypot(x, y)
    light[at] = l
    as[at] = x
    bs[at] = y
    chroma[at] = c
    const hue = hueOf(x, y)
    meanChroma += c * weight
    if (l < 0.35) dark += weight
    if (hue > 25 && hue < 72 && c > 0.04 && c < 0.14 && l > 0.52 && l < 0.92) lit += weight
    if (Math.max(r, g, b) >= clipped) continue
    unclipped += 1
    for (const [channel, value] of lines.entries()) powers[channel]! += value ** 6 * weight
    if (c >= 0.075 || l <= 0.55) continue
    neutral += weight
    neutrals.push(at)
  }
  const [p005, p05, p25, p50, p75, p95, p995] = quantiles(light, weights, [0.005, 0.05, 0.25, 0.5, 0.75, 0.95, 0.995])
  let topWeight = 0
  let top = 0
  for (let at = 0; at < count; at += 1)
    if (light[at]! >= p75!) {
      topWeight += weights[at]!
      top += chroma[at]! * weights[at]!
    }
  return {
    p005: p005!,
    p05: p05!,
    p25: p25!,
    p50: p50!,
    p75: p75!,
    p95: p95!,
    p995: p995!,
    topChroma: top / topWeight,
    meanChroma,
    dark,
    lit,
    neutral,
    ...neutralsOf(neutrals, light, as, bs, weights),
    greyTint: unclipped > fewest ? greyOf(powers) : [0, 0],
    plain: neutral === 0 ? 0 : plainBorder(light, chroma, width, height),
  }
}

function neutralsOf(
  neutrals: readonly number[],
  light: Float64Array,
  as: Float64Array,
  bs: Float64Array,
  weights: Float64Array,
): Pick<PhotoStats, "neutralTint" | "neutralSpread" | "neutralLight"> {
  if (neutrals.length <= fewest) return { neutralTint: [0, 0], neutralSpread: 1, neutralLight: 0 }
  const picked = (from: Float64Array, among: readonly number[]) => among.map((at) => from[at]!)
  const [bright] = quantiles(picked(light, neutrals), picked(weights, neutrals), [0.6])
  const kept = neutrals.filter((at) => light[at]! >= bright!)
  const own = picked(weights, kept)
  const [a] = quantiles(picked(as, kept), own, [0.5])
  const [b] = quantiles(picked(bs, kept), own, [0.5])
  return {
    neutralTint: [a!, b!],
    neutralSpread: median(kept.map((at) => Math.hypot(as[at]! - a!, bs[at]! - b!))),
    neutralLight: median(picked(light, kept)),
  }
}

function greyOf(powers: readonly number[]): Tint {
  const [r, g, b] = powers.map((power) => power ** (1 / 6)) as [number, number, number]
  const level = luminance(r, g, b)
  if (level === 0) return [0, 0]
  const [, x, y] = labOf((r / level) * 0.5, (g / level) * 0.5, (b / level) * 0.5)
  return [x, y]
}

function plainBorder(light: Float64Array, chroma: Float64Array, width: number, height: number): number {
  const edge = Math.max(2, Math.round(0.06 * Math.min(width, height)))
  let border = 0
  let plain = 0
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      if (y >= edge && y < height - edge && x >= edge && x < width - edge) continue
      const at = y * width + x
      border += 1
      if (chroma[at]! < 0.035 && light[at]! > 0.62) plain += 1
    }
  return plain / border
}

export function castOf({ neutralTint, greyTint }: PhotoStats): Tint {
  const agreed = (a: number, b: number) => (a * b > 0 ? Math.sign(a) * Math.sqrt(Math.abs(a * b)) : 0)
  return [agreed(neutralTint[0], greyTint[0]), agreed(neutralTint[1], greyTint[1])]
}
