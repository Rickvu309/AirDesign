import { counts } from "../../tree/index.js"

const curve = counts({ cubic: 3, bias: 0.5 })
const scatter = counts({
  horizontal: 1597334677,
  vertical: 3812015801,
  mix: 2246822507,
  high: 16,
  low: 13,
  range: 4294967296,
})

export const tau = Math.PI * 2
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export const smooth = (t: number) => t * t * (curve.cubic - 2 * t)
export const wrap = (x: number, period: number) => x - period * Math.floor(x / period)
export const frac = (x: number) => x - Math.floor(x)

export function hash(x: number, y: number, seed = 0) {
  let n = Math.imul(x, scatter.horizontal) ^ Math.imul(y, scatter.vertical) ^ seed
  n = Math.imul(n ^ (n >>> scatter.high), scatter.mix)
  return ((n ^ (n >>> scatter.low)) >>> 0) / scatter.range
}

export function noise(x: number, y: number, rate: number, across: number, period: number) {
  const u = wrap(x * rate, period * rate),
    v = wrap(y * across, period * across)
  const i = Math.floor(u),
    j = Math.floor(v)
  const k = (i + 1) % (period * rate),
    l = (j + 1) % (period * across)
  const t = smooth(u - i)
  return mix(mix(hash(i, j), hash(k, j), t), mix(hash(i, l), hash(k, l), t), smooth(v - j)) - curve.bias
}
