import type { Depths } from "./depth.js"

const parts = 5
const reach = 0.1
const nearer = 1.14

type Level = { readonly wide: number; readonly high: number; readonly values: Float32Array }

function halved({ wide, high, values }: Level): Level {
  const [w, h] = [Math.ceil(wide / 2), Math.ceil(high / 2)]
  const next = new Float32Array(w * h * parts)
  for (let y = 0; y < high; y++)
    for (let x = 0; x < wide; x++) {
      const from = (y * wide + x) * parts
      const to = ((y >> 1) * w + (x >> 1)) * parts
      const weight = values[from + 4]!
      for (let part = 0; part < 4; part++) next[to + part]! += values[from + part]! * weight
      next[to + 4]! += weight
    }
  for (let at = 0; at < next.length; at += parts) {
    const weight = next[at + 4]!
    if (weight > 0) for (let part = 0; part < 4; part++) next[at + part]! /= weight
    next[at + 4] = Math.min(1, weight)
  }
  return { wide: w, high: h, values: next }
}

function fillFrom({ wide, high, values }: Level, small: Level) {
  const read = (x: number, y: number, part: number) => small.values[(y * small.wide + x) * parts + part]!
  const place = (at: number, most: number) => {
    const exact = Math.min(most - 1, Math.max(0, (at + 0.5) / 2 - 0.5))
    const low = Math.floor(exact)
    return [low, Math.min(most - 1, low + 1), exact - low] as const
  }
  for (let y = 0; y < high; y++)
    for (let x = 0; x < wide; x++) {
      const at = (y * wide + x) * parts
      const weight = values[at + 4]!
      if (weight >= 1) continue
      const [left, right, across] = place(x, small.wide)
      const [top, bottom, down] = place(y, small.high)
      for (let part = 0; part < 4; part++) {
        const above = read(left, top, part) * (1 - across) + read(right, top, part) * across
        const below = read(left, bottom, part) * (1 - across) + read(right, bottom, part) * across
        values[at + part] = values[at + part]! * weight + (above * (1 - down) + below * down) * (1 - weight)
      }
      values[at + 4] = 1
    }
}

function inFront({ wide, high, far }: Pick<Depths, "wide" | "high" | "far">): Uint8Array {
  const around = Math.round(wide * reach)
  return Uint8Array.from({ length: wide * high }, (_, at) => {
    const x = at % wide
    const row = at - x
    let most = 0
    for (let column = Math.max(0, x - around); column <= Math.min(wide - 1, x + around); column += 2)
      most = Math.max(most, far[row + column]!)
    return most > far[at]! * nearer ? 1 : 0
  })
}

export function behindOf(depths: Pick<Depths, "wide" | "high" | "far">, colours: Uint8ClampedArray) {
  const { wide, high, far } = depths
  const front = inFront(depths)
  const values = new Float32Array(wide * high * parts)
  for (let at = 0; at < front.length; at++)
    if (front[at] === 0) {
      for (let part = 0; part < 3; part++) values[at * parts + part] = colours[at * 4 + part]!
      values.set([Math.log(far[at]!), 1], at * parts + 3)
    }
  const levels: Level[] = [{ wide, high, values }]
  for (let last = levels[0]!; Math.min(last.wide, last.high) > 3; last = levels.at(-1)!) levels.push(halved(last))
  for (let at = levels.length - 2; at >= 0; at--) fillFrom(levels[at]!, levels[at + 1]!)
  const seen = new Uint8ClampedArray(wide * high * 4).fill(255)
  for (let at = 0; at < front.length; at++)
    for (let part = 0; part < 3; part++) seen[at * 4 + part] = values[at * parts + part]!
  return {
    colours: seen,
    far: Float32Array.from(front, (_, at) => Math.max(far[at]!, Math.exp(values[at * parts + 3]!)) * 1.02),
  }
}
