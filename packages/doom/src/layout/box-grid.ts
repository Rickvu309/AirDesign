import type { Rect } from "../model/index.js"

const cell = 64
const widest = 64

export type BoxGrid = {
  readonly filled: number
  readonly some: (area: Rect, holds: (at: number) => boolean) => boolean
}

const span = (low: number, high: number) => [Math.floor(low / cell), Math.floor(high / cell)] as const

function cellsOf({ x, y, w, h }: Rect) {
  const [left, right] = span(x, x + w)
  const [top, bottom] = span(y, y + h)
  const fits = Number.isFinite(left + right + top + bottom) && (right - left + 1) * (bottom - top + 1) <= widest
  return { left, right, top, bottom, fits }
}

export function boxGrid(boxes: readonly Rect[]): BoxGrid {
  const cells = new Map<number, Map<number, number[]>>()
  const always: number[] = []
  let filled = 0
  for (const [at, box] of boxes.entries()) {
    const { left, right, top, bottom, fits } = cellsOf(box)
    if (!fits) {
      always.push(at)
      continue
    }
    for (let column = left; column <= right; column += 1) {
      let rows = cells.get(column)
      if (rows === undefined) cells.set(column, (rows = new Map()))
      for (let row = top; row <= bottom; row += 1) {
        filled += 1
        const held = rows.get(row)
        if (held === undefined) rows.set(row, [at])
        else held.push(at)
      }
    }
  }
  return {
    filled,
    some: (area, holds) => {
      const { left, right, top, bottom, fits } = cellsOf(area)
      if (!fits) return boxes.some((_, at) => holds(at))
      if (always.some(holds)) return true
      for (let column = left; column <= right; column += 1) {
        const rows = cells.get(column)
        if (rows === undefined) continue
        for (let row = top; row <= bottom; row += 1) if (rows.get(row)?.some(holds) === true) return true
      }
      return false
    },
  }
}
