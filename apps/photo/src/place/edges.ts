import { type Grid, stretched } from "./grid.ts"

export const finer = 3
const reach = 4
const jump = 1.12
const colourApart = 500
const placeApart = 9

function spread(values: Float32Array, { wide, high }: Grid, most: (...values: readonly number[]) => number) {
  const along = (from: Float32Array, across: boolean) =>
    from.map((own, at) => {
      const [column, row] = [at % wide, Math.floor(at / wide)]
      let found = own
      for (let step = -reach; step <= reach; step += 1) {
        const [x, y] = across ? [column + step, row] : [column, row + step]
        if (x >= 0 && y >= 0 && x < wide && y < high) found = most(found, from[y * wide + x]!)
      }
      return found
    })
  return along(along(values, true), false)
}

function calmIn(mask: Uint8Array, { wide, high }: Grid): Uint8Array {
  return mask.map((own, at) => {
    const [column, row] = [at % wide, Math.floor(at / wide)]
    for (let y = Math.max(0, row - 2); own === 1 && y <= Math.min(high - 1, row + 2); y += 1)
      for (let x = Math.max(0, column - 2); x <= Math.min(wide - 1, column + 2); x += 1)
        if (mask[y * wide + x] !== 1) return 0
    return own
  })
}

export function fineDepth(far: Float32Array, size: Grid, rgb: ArrayLike<number>, ground: Uint8Array): Float32Array {
  const { wide, high } = size
  const [fineWide, fineHigh] = [wide * finer, high * finer]
  const nearest = spread(far, size, Math.min)
  const farthest = spread(far, size, Math.max)
  const calm = calmIn(ground, size)
  const middle = (at: number) => ((Math.floor(at / wide) * finer + 1) * fineWide + (at % wide) * finer + 1) * 3
  const chosen = (own: number, pixel: number) => {
    const [column, row] = [own % wide, Math.floor(own / wide)]
    const cut = Math.sqrt(nearest[own]! * farthest[own]!)
    let [near, nearSum, away, awaySum] = [0, 0, 0, 0]
    for (let y = Math.max(0, row - reach); y <= Math.min(high - 1, row + reach); y += 1)
      for (let x = Math.max(0, column - reach); x <= Math.min(wide - 1, column + reach); x += 1) {
        const at = y * wide + x
        const from = middle(at)
        const colour =
          (rgb[from]! - rgb[pixel]!) ** 2 +
          (rgb[from + 1]! - rgb[pixel + 1]!) ** 2 +
          (rgb[from + 2]! - rgb[pixel + 2]!) ** 2
        const apart = (x - column) ** 2 + (y - row) ** 2
        const weight = Math.exp(-colour / colourApart - apart / placeApart) + 1e-9
        if (far[at]! < cut) {
          near += weight
          nearSum += weight * far[at]!
        } else {
          away += weight
          awaySum += weight * far[at]!
        }
      }
    return near >= away ? nearSum / near : awaySum / away
  }
  const out = stretched((column, row) => far[row * wide + column]!, size, { wide: fineWide, high: fineHigh })
  for (let at = 0; at < out.length; at += 1) {
    const own = Math.floor(at / fineWide / finer) * wide + Math.floor((at % fineWide) / finer)
    if (calm[own] !== 1 && farthest[own]! / nearest[own]! >= jump) out[at] = chosen(own, at * 3)
  }
  return out
}
