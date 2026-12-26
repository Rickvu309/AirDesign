import { cells } from "./distance.js"
import { spreadOut } from "./spread.js"

const coarsest = 16
const finest = 256
const pull = 1.6
const brim = 10

function relaxed(on: Float32Array, field: Float32Array, wide: number, rounds: number) {
  for (let round = 0; round < rounds * 2; round++)
    for (let y = 1; y < wide - 1; y++)
      for (let x = 1 + ((y + round) & 1); x < wide - 1; x += 2) {
        const at = y * wide + x
        if (on[at] === 0) continue
        const around = field[at - 1]! + field[at + 1]! + field[at - wide]! + field[at + wide]!
        field[at]! += pull * ((around + 1) / 4 - field[at]!)
      }
}

function brimmed(field: Float32Array, inside: Float32Array): Float32Array {
  const past = Uint8Array.from(inside, (far) => (far > brim ? 1 : 0))
  if (!past.includes(1)) return field
  const slope = spreadOut(
    field.map((value, at) => value / Math.max(1, inside[at]!)),
    past,
    { coarse: 4, rounds: 6 },
  )
  return field.map((value, at) => {
    const far = inside[at]!
    const share = Math.min(1, Math.max(0, far / brim - 1))
    return far > 0 ? value * share + slope[at]! * far * (1 - share) : value
  })
}

export function cushionOf(mask: Uint8Array, inside: Float32Array): Float32Array {
  let field = new Float32Array(0)
  for (let wide = coarsest; wide <= finest; wide *= 2) {
    const each = cells / wide
    const before = field
    const on = new Float32Array(wide * wide)
    field = new Float32Array(wide * wide)
    for (let y = 0; y < wide; y++)
      for (let x = 0; x < wide; x++) {
        const at = y * wide + x
        on[at] = mask[Math.floor((y + 0.5) * each) * cells + Math.floor((x + 0.5) * each)]!
        if (wide > coarsest && on[at]) field[at] = 4 * before[(y >> 1) * (wide / 2) + (x >> 1)]!
      }
    relaxed(on, field, wide, wide < 64 ? 400 : 90)
  }
  const top = field.reduce((most, value) => Math.max(most, value), 1e-6)
  const share = finest / cells
  const placed = (at: number) => Math.min(finest - 1.001, Math.max(0, (at + 0.5) * share - 0.5))
  const full = Float32Array.from({ length: cells * cells }, (_, at) => {
    const [x, y] = [placed(at % cells), placed(Math.floor(at / cells))]
    const [column, row] = [Math.floor(x), Math.floor(y)]
    const [a, b] = [x - column, y - row]
    const from = row * finest + column
    const upper = field[from]! * (1 - a) + field[from + 1]! * a
    const lower = field[from + finest]! * (1 - a) + field[from + finest + 1]! * a
    return (upper * (1 - b) + lower * b) / top
  })
  return brimmed(full, inside).map((value) => Math.sqrt(Math.max(0, value)))
}
