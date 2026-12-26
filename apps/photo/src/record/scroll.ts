import type { Box } from "../photo-wire.ts"
import type { Reel } from "./reel.ts"

const columns = 24
const mostApart = 40
const farthest = 0.85
const leastMoved = 4
const mustMatch = 0.25

function rowsOf({ width }: Reel, frame: Uint8Array, box: Box): Float32Array[] {
  const wide = Math.max(1, Math.floor(box.w / columns))
  return Array.from({ length: box.h }, (_, row) =>
    Float32Array.from({ length: columns }, (__, column) => {
      const from = (box.y + row) * width + box.x + column * wide
      let sum = 0
      for (let at = from; at < from + wide; at += 1) sum += frame[at]!
      return sum / wide
    }),
  )
}

export function scrolledBy(reel: Reel, before: Uint8Array, after: Uint8Array, box: Box): number {
  const [was, is] = [rowsOf(reel, before, box), rowsOf(reel, after, box)]
  const offAt = (by: number) => {
    let [sum, count] = [0, 0]
    for (let row = Math.max(0, by); row < Math.min(box.h, box.h + by); row += 1)
      for (let column = 0; column < columns; column += 1) {
        sum += Math.min(mostApart, Math.abs(was[row]![column]! - is[row - by]![column]!))
        count += 1
      }
    return sum / count
  }
  const still = offAt(0)
  const most = Math.floor(box.h * farthest)
  let [best, low] = [0, still]
  for (let by = -most; by <= most; by += 1) {
    const off = offAt(by)
    if (off < low - 0.01) [best, low] = [by, off]
  }
  return Math.abs(best) > leastMoved && low < mustMatch * still ? best : 0
}
