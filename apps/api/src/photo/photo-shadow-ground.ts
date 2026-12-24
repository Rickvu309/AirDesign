import { clamp } from "./photo-color.js"
import { alongLine, type Plane, runsOf, softLine, widest } from "./photo-plane.js"

export type Ground = {
  readonly contact: Float64Array
  readonly floor: Float64Array
  readonly bottom: Float64Array
  readonly tilt: number
}

const nowhere = -1e6
const held = 0.3

function bottomsOf({ data, width, height }: Plane, thin: number): Float64Array {
  return Float64Array.from({ length: width }, (_, x) => {
    const runs = runsOf(height, (y) => data[y * width + x]! > 0.5).toReversed()
    if (thin === 0) return runs[0]?.[1] ?? nowhere
    return runs.find(([from, to]) => to - from >= thin)?.[1] ?? nowhere
  })
}

function hung(bottom: Float64Array, slope: number): Float64Array {
  const line = Float64Array.from(bottom)
  for (let x = 1; x < line.length; x += 1) line[x] = Math.max(line[x]!, line[x - 1]! - slope)
  for (let x = line.length - 2; x >= 0; x -= 1) line[x] = Math.max(line[x]!, line[x + 1]! - slope)
  return line
}

const near = (gap: number, reach: number) => Math.exp(-((gap / reach) ** 2))

function lowestIn(bottom: Float64Array, from: number, to: number): number {
  let best = from
  for (let x = from + 1; x < to; x += 1) if (bottom[x]! > bottom[best]!) best = x
  return best
}

const spansOf = (contact: Float64Array) => runsOf(contact.length, (x) => contact[x]! > held)

function addFeet(contact: Float64Array, bottom: Float64Array, height: number, size: number): void {
  const width = contact.length
  const line = hung(bottom, 1.3)
  const reach = Math.trunc(0.2 * size)
  const least = (from: number, to: number) => bottom.subarray(from, to).reduce((low, value) => Math.min(low, value))
  const touching = runsOf(width, (x) => bottom[x]! > -1e5 && line[x]! - bottom[x]! < 0.004 * size)
  for (const [from, to] of touching) {
    const foot = lowestIn(bottom, from, to)
    const low = bottom[foot]!
    const known = contact.subarray(Math.max(0, foot - 2), foot + 3).some((value) => value > held)
    if (known || low < height - 0.42 * size) continue
    const left = foot > reach * 0.3 ? least(Math.max(0, foot - reach), foot + 1) : nowhere
    const right = width - foot > reach * 0.3 ? least(foot, Math.min(width, foot + reach + 1)) : nowhere
    if (low - Math.max(left, right) < 0.03 * size) continue
    for (let x = Math.max(0, foot - reach); x < Math.min(width, foot + reach + 1); x += 1)
      if (bottom[x]! > -1e5) contact[x] = Math.max(contact[x]!, near(low - bottom[x]!, 0.006 * size))
  }
}

function dropHandles(contact: Float64Array, plane: Plane): void {
  const spans = spansOf(contact)
  const base = widest(spans)
  if (base === undefined) return
  let sum = 0
  let across = 0
  for (let at = 0; at < plane.data.length; at += 1) {
    sum += plane.data[at]!
    across += plane.data[at]! * (at % plane.width)
  }
  const middle = across / sum
  const wide = base[1] - base[0]
  if (wide < 0.4 * plane.width || middle < base[0] || middle >= base[1]) return
  for (const [from, to] of spans) if (to - from < 0.25 * wide) contact.fill(0, from, to)
}

function roundSides(contact: Float64Array, bottom: Float64Array, size: number): void {
  for (const [from, to] of spansOf(contact)) {
    const step = Math.max(2, Math.trunc(0.15 * (to - from)))
    const foot = lowestIn(bottom, from, to)
    const low = bottom[foot]!
    const sides = [
      [from - step, from, foot, from],
      [to - 1 + step, foot, to, to - 1],
    ] as const
    for (const [out, start, end, edge] of sides) {
      if (out < 0 || out >= contact.length || bottom[out]! <= -1e5) continue
      if (bottom[edge]! - bottom[out]! >= 1.8 * step) continue
      for (let x = start; x < end; x += 1) contact[x]! *= near(low - bottom[x]!, 0.02 * size)
    }
  }
}

const mean = (values: Float64Array) => values.reduce((sum, value) => sum + value, 0) / values.length

function tiltOf(contact: Float64Array, bottom: Float64Array, only: number): number {
  const [from, to] = widest(spansOf(contact)) ?? [only, only + 1]
  const wide = to - from
  if (wide <= 0.2 * contact.length) return 0.3
  const line = bottom.subarray(from, to)
  const end = Math.max(1, Math.floor(wide / 20))
  const sag =
    line.reduce((low, value) => Math.max(low, value)) - (mean(line.slice(0, end)) + mean(line.slice(-end))) / 2
  return clamp(sag / (wide / 2), 0.2, 0.45)
}

function groundUnder(plane: Plane, bottom: Float64Array): Ground {
  const { width, height } = plane
  const size = Math.sqrt(width * height)
  const line = hung(bottom, 0.6)
  const contact = Float64Array.from(bottom, (low, x) =>
    low > -1e5 && low > height - 0.42 * size ? near(line[x]! - low, 0.006 * size) : 0,
  )
  for (const [from, to] of spansOf(contact)) if (to - from < 0.006 * size) contact.fill(0, from, to)
  if (contact.filter((value) => value > held).length < 0.45 * width) addFeet(contact, bottom, height, size)
  dropHandles(contact, plane)
  roundSides(contact, bottom, size)
  if (!contact.some((value) => value > held)) contact[lowestIn(bottom, 0, width)] = 1
  const touching = [...contact.keys()].filter((x) => contact[x]! > held)
  const heights = touching.map((x) => bottom[x]!)
  const floor = softLine(
    Float64Array.from({ length: width }, (_, x) => alongLine(x, touching, heights)),
    0.012 * size,
  )
  return { contact, floor, bottom, tilt: tiltOf(contact, bottom, touching[0]!) }
}

const highest = (values: Float64Array) => values.reduce((high, value) => Math.max(high, value))

export function groundOf(plane: Plane): Ground {
  const size = Math.sqrt(plane.width * plane.height)
  const bottom = bottomsOf(plane, 0)
  const firm = bottomsOf(plane, 0.03 * size)
  if (highest(firm) < highest(bottom) - 0.01 * size) {
    const found = groundUnder(plane, firm)
    const broad = found.contact.filter((value) => value > held).length >= 0.3 * plane.width
    if (broad && found.floor.every((value) => value > 0)) return found
  }
  return groundUnder(plane, bottom)
}
