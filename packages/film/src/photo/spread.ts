import { cells } from "./distance.js"

type How = { readonly coarse: number; readonly rounds: number }

export function blurred(field: Float64Array, wide: number, rounds: number): Float64Array {
  let from = field
  for (let round = 0; round < 2 * rounds; round++) {
    const step = round % 2 ? wide : 1
    const before = from
    from = before.map((value, at) => (2 * value + (before[at - step] ?? 0) + (before[at + step] ?? 0)) / 4)
  }
  return from
}

function blurredOver(field: Float32Array, over: Uint8Array, { coarse, rounds }: How): Float64Array {
  const small = cells / coarse
  const sums = new Float64Array(small * small)
  const shares = new Float64Array(small * small)
  for (let at = 0; at < field.length; at++) {
    if (!over[at]) continue
    const cell = Math.floor(at / cells / coarse) * small + Math.floor((at % cells) / coarse)
    sums[cell]! += field[at]!
    shares[cell]!++
  }
  const even = blurred(shares, small, rounds)
  return blurred(sums, small, rounds).map((sum, at) => sum / Math.max(1e-300, even[at]!))
}

export function spreadOut(field: Float32Array, over: Uint8Array, how: How): Float32Array {
  const small = cells / how.coarse
  const even = blurredOver(field, over, how)
  const placed = (at: number) => Math.min(small - 1.001, Math.max(0, (at + 0.5) / how.coarse - 0.5))
  return field.map((_, at) => {
    const [x, y] = [placed(at % cells), placed(Math.floor(at / cells))]
    const [column, row] = [Math.floor(x), Math.floor(y)]
    const [a, b] = [x - column, y - row]
    const from = row * small + column
    const upper = even[from]! * (1 - a) + even[from + 1]! * a
    return upper * (1 - b) + (even[from + small]! * (1 - a) + even[from + small + 1]! * a) * b
  })
}
