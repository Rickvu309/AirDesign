import type { Standing } from "../leap/standing.js"

type Pixels = Pick<ImageData, "data" | "width" | "height">

const side = 160
const opaque = 127
const closes = 6

function sampled({ data, width, height }: Pixels, { x, y, half }: Standing["box"]): Uint8Array {
  const step = (2 * half * width) / side
  const [left, top] = [(x - half) * width, (y - half) * width]
  return Uint8Array.from({ length: side * side }, (_, at) => {
    const column = Math.floor(left + ((at % side) + 0.5) * step)
    const row = Math.floor(top + (Math.floor(at / side) + 0.5) * step)
    const inside = column >= 0 && row >= 0 && column < width && row < height
    return inside && data[(row * width + column) * 4 + 3]! > opaque ? 1 : 0
  })
}

function holeIn(shape: Uint8Array): number {
  const near = [...Array(closes * 2 + 1).keys()]
    .flatMap((x) => [...Array(closes * 2 + 1).keys()].map((y) => [x - closes, y - closes] as const))
    .filter(([x, y]) => x * x + y * y < closes * closes + 4)
  const closed = shape.map((_, at) => {
    const [column, row] = [at % side, Math.floor(at / side)]
    return near.some(([x, y]) => {
      const [across, down] = [column + x, row + y]
      return across >= 0 && down >= 0 && across < side && down < side && shape[down * side + across] === 1
    })
      ? 1
      : 0
  })
  const reached = Uint8Array.from(closed)
  const waiting = [...reached.keys()].filter((at) => {
    const [column, row] = [at % side, Math.floor(at / side)]
    return column === 0 || row === 0 || column === side - 1 || row === side - 1
  })
  while (waiting.length > 0) {
    const at = waiting.pop()!
    if (reached[at] === 1) continue
    reached[at] = 1
    if (at % side > 0) waiting.push(at - 1)
    if (at % side < side - 1) waiting.push(at + 1)
    if (at >= side) waiting.push(at - side)
    if (at < side * (side - 1)) waiting.push(at + side)
  }
  return reached.reduce((sum, is) => sum + 1 - is, 0)
}

type Stands = "I1" | "O0" | ""

export function standsFor(cut: Pixels, box: Standing["box"]): Stands {
  const shape = sampled(cut, box)
  const rows = Array.from({ length: side }, (_, y) => {
    const row = shape.subarray(y * side, (y + 1) * side)
    return { from: row.indexOf(1), to: row.lastIndexOf(1) + 1 }
  }).filter(({ from }) => from >= 0)
  if (rows.length === 0) return ""
  const across = Math.max(...rows.map(({ from, to }) => to - from))
  const middles = rows.map(({ from, to }) => (from + to) / 2).sort((a, b) => a - b)
  const middle = middles[middles.length >> 1]!
  const uneven = middles.reduce((sum, at) => sum + Math.abs(at - middle), 0) / rows.length / across
  const filled = shape.reduce((sum, is) => sum + is, 0)
  const full = filled / (across * rows.length)
  const tall = rows.length / across
  if (holeIn(shape) / filled > 0.12 && tall > 0.7 && tall < 1.5) return "O0"
  if (uneven < 0.05 && tall > 0.9 && tall < 1.1 && Math.abs(full - Math.PI / 4) < 0.03) return "O0"
  return tall > 1.38 && full > 0.5 ? "I1" : ""
}

export function letterIn(word: string, stands: Stands, asked: number | null): number {
  if (asked !== null) return Math.round(asked)
  const letters = [...word]
  const middle = (letters.length - 1) / 2
  const fits = letters.flatMap((letter, at) => (stands.includes(letter) ? [at] : []))
  return fits.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? -1
}
