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

export function differsMore(a: Uint8Array, b: Uint8Array, most: number): boolean {
  let count = 0
  for (let at = 0; at < a.length; at += 1) if (Math.abs(a[at]! - b[at]!) > differs && (count += 1) > most) return true
  return false
}

type Stretch = { readonly from: number; to: number; readonly row: number; count: number; root: number }

function stretchesIn({ width, height }: Reel, cells: Uint8Array, join: number) {
  const all: Stretch[] = []
  const rows: number[] = []
  let own: Stretch | undefined
  for (let at = cells.indexOf(1); at >= 0; at = cells.indexOf(1, at + 1)) {
    const row = Math.floor(at / width)
    const x = at - row * width
    while (rows.length <= row) rows.push(all.length)
    if (own === undefined || own.row !== row || x - own.to > join)
      all.push((own = { from: x, to: x, row, count: 0, root: all.length }))
    own.to = x
    own.count += 1
  }
  while (rows.length < height) rows.push(all.length)
  return { all, rows }
}

export function patchesIn(reel: Reel, cells: Uint8Array, join: number): Patch[] {
  const { all, rows } = stretchesIn(reel, cells, join)
  const rootOf = (at: number): number => {
    let root = at
    while (all[root]!.root !== root) root = all[root]!.root
    all[at]!.root = root
    return root
  }
  all.forEach((own, at) => {
    for (let above = rows[Math.max(0, own.row - join)]!; above < rows[own.row]!; above += 1) {
      const other = all[above]!
      if (other.from - own.to > join || own.from - other.to > join) continue
      const [one, two] = [rootOf(above), rootOf(at)]
      all[Math.max(one, two)]!.root = Math.min(one, two)
    }
  })
  const found = new Map<number, { x: number; y: number; right: number; low: number; count: number }>()
  all.forEach(({ from, to, row, count }, at) => {
    const root = rootOf(at)
    const patch = found.get(root)
    if (patch === undefined) found.set(root, { x: from, y: row, right: to, low: row, count })
    else {
      patch.x = Math.min(patch.x, from)
      patch.right = Math.max(patch.right, to)
      patch.low = row
      patch.count += count
    }
  })
  return [...found.values()].map(({ x, y, right, low, count }) => ({ x, y, w: right - x + 1, h: low - y + 1, count }))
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
