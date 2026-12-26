import { feelAt } from "../feel.js"
import type { Ease, Key } from "../shot.js"

const marks = 64
type Point = { readonly x: number; readonly y: number }

export function bentKeys(
  way: Point,
  bend: number,
  from: number,
  to: number,
  feel: Ease,
  off: Point = { x: 0, y: 0 },
): readonly Key[] {
  const isStraight = bend === 0 || (way.x === 0 && way.y === 0)
  if (isStraight && off.x === 0 && off.y === 0) return []
  if (to <= from) return [{ at: from, x: 0, y: 0, ease: "cut" }]
  return Array.from({ length: marks + 1 }, (_, at) => {
    const time = at / marks
    const done = at === marks ? 1 : feelAt(feel, time)
    const arc = at === 0 || isStraight ? 0 : 4 * done * (1 - done) * bend
    return {
      at: from + (to - from) * time,
      x: way.y * arc + off.x * (1 - done),
      y: -way.x * arc + off.y * (1 - done),
      ease: at === 0 && off.x === 0 && off.y === 0 ? "cut" : "even",
    }
  })
}
