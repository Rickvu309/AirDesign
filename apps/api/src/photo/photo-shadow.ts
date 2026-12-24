import { clamp, linear, luminance, smooth, type Triple } from "./photo-color.js"
import {
  alongLine,
  curved,
  evenly,
  type Plane,
  planeOf,
  resized,
  runsOf,
  smeared,
  softened,
  widest,
} from "./photo-plane.js"
import { type Ground, groundOf } from "./photo-shadow-ground.js"
import type { Pixels } from "./photo-pixels.js"

export const lightSides = ["left", "right", "above"] as const
export type LightSide = (typeof lightSides)[number]

export const workSide = 640
const softScale = 0.4
const falls: Record<LightSide, number> = { left: 1, right: -1, above: 0 }

export type Cast = Plane & { readonly padX: number; readonly padY: number }

export function cutByFrame({ data, width, height }: Plane): boolean {
  const columns = new Uint8Array(width)
  const rows = new Uint8Array(height)
  const [low, left, right] = [new Uint8Array(width), new Uint8Array(height), new Uint8Array(height)]
  const edge = Math.max(2, Math.round(height * 0.004))
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      if (data[y * width + x]! <= 0.5) continue
      columns[x] = rows[y] = 1
      if (y >= height - edge) low[x] = 1
      if (x < edge) left[y] = 1
      if (x >= width - edge) right[y] = 1
    }
  const spread = (marks: Uint8Array) => marks.lastIndexOf(1) - marks.indexOf(1) + 1
  const count = (marks: Uint8Array) => marks.reduce((sum, mark) => sum + mark, 0)
  if (!columns.includes(1)) return false
  if (count(low) > 0.08 * spread(columns)) return true
  const quarter = 0.25 * spread(rows)
  const last = rows.lastIndexOf(1)
  return [left, right].some(
    (side) => count(side.subarray(Math.max(0, last - Math.trunc(quarter)), last + 1)) > 0.4 * quarter,
  )
}

function contactUnder({ contact, bottom }: Ground, out: Cast, size: number): readonly [Plane, Plane] {
  const band = planeOf(out.width, out.height)
  for (const [x, strength] of contact.entries()) {
    if (strength === 0) continue
    const top = out.padY + bottom[x]! - 0.02 * size
    const end = out.padY + bottom[x]! + 0.0015 * size
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(out.height, end); y += 1)
      band.data[y * out.width + out.padX + x] = clamp(y - top, 0, 1) * clamp(end - y, 0, 1) * strength
  }
  const w = 0.0045 * size
  const scaled = (plane: Plane, by: number) => {
    for (let at = 0; at < plane.data.length; at += 1) plane.data[at] = Math.min(1, plane.data[at]! * by)
    return plane
  }
  return [scaled(softened(band, w, w), 1.9), scaled(softened(band, w * 3.4 * 0.6, w * 3.4), 2.2)]
}

function filled({ data, width, height }: Plane): number {
  let sum = 0
  let extent = 0
  for (let x = 0; x < width; x += 1) {
    let first = -1
    let last = -1
    let column = 0
    for (let y = 0; y < height; y += 1) {
      column += data[y * width + x]!
      if (data[y * width + x]! <= 0.5) continue
      if (first < 0) first = y
      last = y
    }
    if (first < 0) continue
    extent += last - first + 1
    sum += column
  }
  return sum / Math.max(1, extent)
}

type Band = { readonly half: Float64Array; readonly middle: Float64Array; readonly cover: Float64Array }

function bandOf(rows: Plane, from: number, to: number): Band {
  const cover = Float64Array.from({ length: rows.width }, (_, x) => {
    let sum = 0
    for (let y = from; y < to; y += 1) sum += rows.data[y * rows.width + x]!
    return sum / (to - from)
  })
  const half = new Float64Array(rows.width)
  const middle = new Float64Array(rows.width)
  for (const [start, end] of runsOf(rows.width, (x) => cover[x]! > 0.12)) {
    half.fill((end - start) / 2, start, end)
    middle.fill((start + end) / 2, start, end)
  }
  return { half, middle, cover }
}

type Disc = { readonly center: Float64Array; readonly reach: Float64Array; readonly band: Band }

function thrown({ center, reach, band }: Disc, out: Cast, right: number, up: number): Plane {
  const ends = planeOf(out.width + 2, out.height + 2)
  const add = (x: number, y: number, value: number) => {
    const row = clamp(y, 0, out.height - 1)
    const whole = Math.floor(row)
    const part = row - whole
    ends.data[whole * ends.width + x]! += value * (1 - part)
    ends.data[(whole + 1) * ends.width + x]! += value * part
  }
  for (const [x, half] of band.half.entries()) {
    if (half === 0) continue
    const place = x + out.padX + right
    const whole = Math.floor(place)
    const value = clamp(band.cover[x]! / 0.5, 0, 1)
    for (const [at, share] of [
      [whole, 1 - (place - whole)],
      [whole + 1, place - whole],
    ] as const) {
      if (at < 0 || at >= out.width) continue
      add(at, center[x]! - reach[x]! - up, value * share)
      add(at, center[x]! + reach[x]! - up, -value * share)
    }
  }
  const disc = planeOf(out.width, out.height)
  for (let x = 0; x < out.width; x += 1) {
    let sum = 0
    for (let y = 0; y < out.height; y += 1) {
      sum += ends.data[y * ends.width + x]!
      disc.data[y * out.width + x] = clamp(sum, 0, 1)
    }
  }
  return disc
}

function slicesOf(plane: Plane, ground: Ground, out: Cast, side: LightSide) {
  const size = Math.sqrt(plane.width * plane.height) * softScale
  const small = resized(
    plane,
    Math.max(1, Math.round(plane.width * softScale)),
    Math.max(1, Math.round(plane.height * softScale)),
    evenly,
  )
  const { width, height } = small
  const columns = Float64Array.from({ length: plane.width }, (_, x) => x)
  const source = (x: number) => (x + 0.5) / softScale
  const floor = Float64Array.from(
    { length: width },
    (_, x) => alongLine(source(x) - 0.5, columns, ground.floor) * softScale,
  )
  const lowest = Array.from(floor, (value) => clamp(Math.round(value), 1, height))
  const top = Math.max(...lowest)
  const rows = planeOf(width, top + 1)
  for (const [x, low] of lowest.entries())
    for (let up = 0; up < low; up += 1) rows.data[up * width + x] = small.data[(low - 1 - up) * width + x]!
  const steps = [0]
  while (steps.at(-1)! < top) steps.push(steps.at(-1)! + Math.max(1, 1.6 * (0.006 * size + 0.1 * steps.at(-1)!)))
  steps[steps.length - 1] = top
  const thin = 0.2 + 0.8 * smooth(0.3, 0.5, filled(plane))
  const feet = runsOf(plane.width, (x) => ground.contact[x]! > 0.3)
  const base = widest(feet)
  const margin = Math.trunc(0.02 * Math.sqrt(plane.width * plane.height))
  const above = (x: number) => !feet.some(([from, to]) => x >= from - margin && x < to + margin)
  const deep = Float64Array.from({ length: width }, (_, x) =>
    base !== undefined && above(clamp(Math.trunc(source(x)), 0, plane.width - 1))
      ? ((base[1] - base[0]) / 2) * softScale
      : 0,
  )
  const flat: Cast = {
    ...planeOf(width + 2 * Math.trunc(out.padX * softScale), height + 2 * Math.trunc(out.padY * softScale)),
    padX: Math.trunc(out.padX * softScale),
    padY: Math.trunc(out.padY * softScale),
  }
  const cast = planeOf(flat.width, flat.height)
  const ambient = planeOf(flat.width, flat.height)
  for (let step = 0; step + 1 < steps.length; step += 1) {
    const from = Math.trunc(steps[step]!)
    const to = Math.max(from + 1, Math.trunc(steps[step + 1]!))
    const band = bandOf(rows, from, Math.min(to, rows.height))
    const high = (from + to) / 2
    const depth = Array.from(band.half, (half) => (half > 0.12 * width ? thin : 1))
    for (const [x, half] of band.half.entries()) deep[x] = Math.max(deep[x]!, half * depth[x]!)
    if (!band.half.some((half) => half > 0)) continue
    const disc: Disc = {
      band,
      center: Float64Array.from({ length: width }, (_, x) => flat.padY + floor[x]! - ground.tilt * deep[x]!),
      reach: Float64Array.from(
        band.half,
        (half, x) => ground.tilt * depth[x]! * Math.sqrt(Math.max(0, half ** 2 - (x - band.middle[x]!) ** 2)) + 0.5,
      ),
    }
    const sharp = 0.006 * size + 0.1 * high
    const far = smeared(thrown(disc, flat, falls[side] * 0.55 * high, 0.06 * high), sharp * 0.7, sharp)
    const fade = Math.exp((-0.75 * high) / size)
    const wide = 0.012 * size + 0.3 * high
    const under = smeared(thrown(disc, flat, 0, 0), wide * 0.6, wide)
    const dim = Math.exp((-1.6 * high) / size)
    for (let at = 0; at < cast.data.length; at += 1) {
      cast.data[at]! += Math.max(0, far.data[at]! * fade) ** 4
      ambient.data[at] = Math.max(ambient.data[at]!, under.data[at]! * dim)
    }
  }
  for (let at = 0; at < cast.data.length; at += 1) cast.data[at] = 1 - Math.exp(-1.5 * cast.data[at]! ** 0.25)
  return [resized(cast, out.width, out.height, curved), resized(ambient, out.width, out.height, curved)] as const
}

export function shadowUnder(plane: Plane, side: LightSide): Cast {
  const size = Math.sqrt(plane.width * plane.height)
  const padX = Math.trunc(0.62 * plane.height + 0.4 * size)
  const padY = Math.trunc(0.45 * size)
  const out: Cast = { ...planeOf(plane.width + 2 * padX, plane.height + 2 * padY), padX, padY }
  const ground = groundOf(plane)
  const [tight, loose] = contactUnder(ground, out, size)
  const [cast, ambient] = slicesOf(plane, ground, out, side)
  for (let at = 0; at < out.data.length; at += 1)
    out.data[at] =
      1 -
      (1 - 0.62 * clamp(cast.data[at]!, 0, 1)) *
        (1 - 0.34 * clamp(ambient.data[at]!, 0, 1)) *
        (1 - 0.62 * tight.data[at]!) *
        (1 - 0.42 * loose.data[at]!)
  return out
}

function lightnessOf([r, g, b]: Triple): number {
  const level = luminance(linear(r), linear(g), linear(b))
  return level > 0.008856 ? 116 * Math.cbrt(level) - 16 : 903.3 * level
}

export function shadowPicture(cast: Cast, ground: Triple, strength: number): Pixels {
  const { width, height, padX, padY } = cast
  const dark = 1 - smooth(18, 55, lightnessOf(ground))
  const most = Math.max(...ground, 1e-6)
  const ink = ground.map((value) => (value / most) ** 1.6 * 0.1 * most)
  const pool = ground.map((value) => clamp(value + 0.55, 0, 1))
  const w = width - 2 * padX
  const h = height - 2 * padY
  const middle = padX + w / 2
  const low = padY + h - 0.12 * w
  const reach = 0.5 * w + 0.6 * Math.sqrt(w * h)
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < cast.data.length; at += 1) {
    const covered = 1 - (1 - clamp(cast.data[at]!, 0, 0.999)) ** (strength * (1 + 1.2 * dark))
    const alpha = clamp(covered, 0, 0.93)
    const away = Math.hypot(((at % width) - middle) / reach, (Math.floor(at / width) - low) / (0.42 * reach))
    const glow = 0.1 * dark * (1 - smooth(0, 1, away)) * (1 - alpha)
    const whole = alpha + glow
    for (let channel = 0; channel < 3; channel += 1)
      data[at * 4 + channel] = ((ink[channel]! * alpha + pool[channel]! * glow) / Math.max(whole, 1e-6)) * 255 + 0.5
    data[at * 4 + 3] = whole * 255 + 0.5
  }
  return { data, width, height }
}
