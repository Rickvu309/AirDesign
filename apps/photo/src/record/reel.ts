import type { Box } from "../photo-wire.ts"

export type Reel = {
  readonly width: number
  readonly height: number
  readonly rate: number
  readonly frames: readonly Uint8Array[]
}
export type Patch = Box & { readonly count: number }
export type Spot = { readonly x: number; readonly y: number }

const differs = 14

export function changed({ width, height }: Reel, a: Uint8Array, b: Uint8Array): Uint8Array {
  const cells = new Uint8Array(width * height)
  for (let at = 0; at < cells.length; at += 1) cells[at] = Math.abs(a[at]! - b[at]!) > differs ? 1 : 0
  return cells
}

export function patchesIn({ width, height }: Reel, cells: Uint8Array, join: number): Patch[] {
  const seen = new Uint8Array(cells.length)
  const found: Patch[] = []
  const waiting: number[] = []
  for (let start = 0; start < cells.length; start += 1) {
    if (cells[start] === 0 || seen[start] === 1) continue
    let [left, top, right, low, count] = [width, height, 0, 0, 0]
    seen[start] = 1
    waiting.push(start)
    while (waiting.length > 0) {
      const at = waiting.pop()!
      const [x, y] = [at % width, Math.floor(at / width)]
      count += 1
      ;[left, right] = [Math.min(left, x), Math.max(right, x)]
      ;[top, low] = [Math.min(top, y), Math.max(low, y)]
      for (let row = Math.max(0, y - join); row <= Math.min(height - 1, y + join); row += 1)
        for (let column = Math.max(0, x - join); column <= Math.min(width - 1, x + join); column += 1) {
          const next = row * width + column
          if (cells[next] === 0 || seen[next] === 1) continue
          seen[next] = 1
          waiting.push(next)
        }
    }
    found.push({ x: left, y: top, w: right - left + 1, h: low - top + 1, count })
  }
  return found
}

export function around(patches: readonly Patch[]): Patch {
  const [x, y] = [Math.min(...patches.map((each) => each.x)), Math.min(...patches.map((each) => each.y))]
  return {
    x,
    y,
    w: Math.max(...patches.map((each) => each.x + each.w)) - x,
    h: Math.max(...patches.map((each) => each.y + each.h)) - y,
    count: patches.reduce((sum, { count }) => sum + count, 0),
  }
}

export const middleOf = ({ x, y, w, h }: Box): Spot => ({ x: x + w / 2, y: y + h / 2 })

export const tipOf = ({ x, y, w }: Box): Spot => ({ x: x + w / 4, y })

export const isNear = ({ x, y, w, h }: Box, spot: Spot, by: number) =>
  spot.x >= x - by && spot.x <= x + w + by && spot.y >= y - by && spot.y <= y + h + by
