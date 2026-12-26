import { mix, smooth } from "../pose/numbers.js"

export type Random = () => number

export function seeded(seed: number): Random {
  let at = Math.imul(seed, 2654435761) >>> 0
  return () => {
    at = (at + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(at ^ (at >>> 15), at | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

export const bell = (random: Random): number => (random() + random() + random() - 1.5) / 1.5

const shuffled = (() => {
  const random = seeded(7)
  const order = Array.from({ length: 256 }, (_, at) => at)
  for (let at = 255; at > 0; at--) {
    const other = Math.floor(random() * (at + 1))
    ;[order[at], order[other]] = [order[other]!, order[at]!]
  }
  return Uint8Array.from([...order, ...order])
})()

function slope(corner: number, x: number, y: number, z: number): number {
  const u = corner & 8 ? y : x
  const v = (corner & 12) === 0 ? y : (corner & 13) === 12 ? x : z
  return (corner & 1 ? -u : u) + (corner & 2 ? -v : v)
}

export function noise(x: number, y: number, z: number): number {
  const [column, row, layer] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [u, v, w] = [x - column, y - row, z - layer]
  const corner = (right: 0 | 1, up: 0 | 1, back: 0 | 1) => {
    const first = shuffled[(column & 255) + right]! + (row & 255) + up
    return slope(shuffled[shuffled[first]! + (layer & 255) + back]!, u - right, v - up, w - back)
  }
  const line = (up: 0 | 1, back: 0 | 1) => mix(corner(0, up, back), corner(1, up, back), smooth(u))
  const sheet = (back: 0 | 1) => mix(line(0, back), line(1, back), smooth(v))
  return mix(sheet(0), sheet(1), smooth(w))
}
