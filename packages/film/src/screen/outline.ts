import { differs, type Piece } from "./pieces.js"

export type Point = readonly [x: number, y: number]
export type Shape = { readonly around: readonly Point[]; readonly holes: readonly (readonly Point[])[] }

const areaOf = (loop: readonly Point[]): number =>
  loop.reduce((sum, [x, y], at) => {
    const [nextX, nextY] = loop[(at + 1) % loop.length]!
    return sum + x * nextY - nextX * y
  }, 0) / 2

function farthest(points: readonly Point[], from: number, to: number): { readonly at: number; readonly far: number } {
  const [[x, y], [endX, endY]] = [points[from]!, points[to]!]
  const [across, down] = [endX - x, endY - y]
  const long = Math.hypot(across, down)
  let best = { at: -1, far: 0 }
  for (let at = from + 1; at < to; at++) {
    const [overX, overY] = [points[at]![0] - x, points[at]![1] - y]
    const far = long < 1e-6 ? Math.hypot(overX, overY) : Math.abs(overX * down - overY * across) / long
    if (far > best.far) best = { at, far }
  }
  return best
}

function thinned(loop: readonly Point[], slack: number): Point[] {
  const closed = [...loop, loop[0]!]
  const middle = farthest(closed, 0, closed.length - 1).at
  if (middle < 0) return [...loop]
  const kept = new Set([0, middle])
  const waiting = [
    [0, middle],
    [middle, closed.length - 1],
  ]
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    const [from, to] = next as [number, number]
    const { at, far } = farthest(closed, from, to)
    if (far <= slack) continue
    kept.add(at)
    waiting.push([from, at], [at, to])
  }
  return loop.filter((_, at) => kept.has(at))
}

const within = (loop: readonly Point[], [x, y]: Point): boolean =>
  loop.reduce((inside, [toX, toY], at) => {
    const [fromX, fromY] = loop[(at + loop.length - 1) % loop.length]!
    const crosses = toY > y !== fromY > y && x < ((fromX - toX) * (y - toY)) / (fromY - toY) + toX
    return crosses ? !inside : inside
  }, false)

const [top, right, bottom, left] = [0, 1, 2, 3]
const walks: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[left, top]],
  [[top, right]],
  [[left, right]],
  [[right, bottom]],
  [
    [left, top],
    [right, bottom],
  ],
  [[top, bottom]],
  [[left, bottom]],
  [[bottom, left]],
  [[bottom, top]],
  [
    [top, right],
    [bottom, left],
  ],
  [[bottom, right]],
  [[right, left]],
  [[right, top]],
  [[top, left]],
  [],
]

function loopsIn(share: Float32Array, wide: number, high: number): Point[][] {
  const next = new Map<number, number[]>()
  const places = new Map<number, Point>()
  const cut = (x: number, y: number, side: number): number => {
    const down = side === left || side === right ? 1 : 0
    const [column, row] = [side === right ? x + 1 : x, side === bottom ? y + 1 : y]
    const key = (row * wide + column) * 2 + down
    if (!places.has(key)) {
      const here = share[row * wide + column]!
      const there = share[down === 1 ? (row + 1) * wide + column : row * wide + column + 1]!
      const along = (0.5 - here) / (there - here)
      places.set(key, down === 1 ? [column, row + along] : [column + along, row])
    }
    return key
  }
  const on = (x: number, y: number) => (share[y * wide + x]! > 0.5 ? 1 : 0)
  for (let y = 0; y < high - 1; y++)
    for (let x = 0; x < wide - 1; x++) {
      const corners = on(x, y) | (on(x + 1, y) << 1) | (on(x + 1, y + 1) << 2) | (on(x, y + 1) << 3)
      for (const [from, to] of walks[corners]!) {
        const [start, end] = [cut(x, y, from), cut(x, y, to)]
        const known = next.get(start)
        if (known === undefined) next.set(start, [end])
        else known.push(end)
      }
    }
  const loops: Point[][] = []
  for (const start of next.keys()) {
    const loop: Point[] = []
    for (let key = next.get(start)?.pop(); key !== undefined; key = next.get(key)?.pop()) loop.push(places.get(key)!)
    if (loop.length > 3) loops.push(loop)
  }
  return loops
}

const least = 1.2
const colourAt = (data: Uint8ClampedArray, cell: number) =>
  (data[cell * 4]! << 16) | (data[cell * 4 + 1]! << 8) | data[cell * 4 + 2]!

export function outlineOf(piece: Piece, data: Uint8ClampedArray, width: number): Shape[] {
  const { x, y, width: across, height: down, cells, on, whole, step } = piece
  const [wide, high] = [across + 2, down + 2]
  const share = new Float32Array(wide * high)
  const placeOf = (cell: number) => {
    const column = cell % width
    return ((cell - column) / width - y + 1) * wide + column - x + 1
  }
  const own = new Set(whole ? [] : cells)
  const evenAt = (cell: number) => {
    const same = (next: number) => own.has(next) && differs(data, next * 4, colourAt(data, cell)) <= 2
    return (same(cell - 1) && same(cell + 1)) || (same(cell - width) && same(cell + width))
  }
  for (const cell of cells) share[placeOf(cell)] = 1
  for (const cell of cells) {
    const at = placeOf(cell)
    if (whole && share[at - 1]! > 0 && share[at + 1]! > 0 && share[at - wide]! > 0 && share[at + wide]! > 0) continue
    const here = differs(data, cell * 4, on)
    const flat = here < step / 2 && evenAt(cell)
    share[at] = flat ? 1 : Math.min(1, Math.max(0.02, here / Math.max(1, step)))
  }
  const slack = Math.min(across, down) > 60 ? 0.35 : 0.14
  const loops = loopsIn(share, wide, high)
    .map((loop) => thinned(loop, slack).map(([atX, atY]): Point => [atX + x - 0.5, atY + y - 0.5]))
    .map((loop) => ({ loop, area: areaOf(loop) }))
    .filter(({ loop, area }) => loop.length > 2 && Math.abs(area) > least)
    .toSorted((a, b) => Math.abs(b.area) - Math.abs(a.area))
  const way = Math.sign(loops[0]?.area ?? 1)
  const shapes: { around: Point[]; holes: Point[][] }[] = []
  for (const { loop, area } of loops) {
    if (Math.sign(area) === way) shapes.push({ around: loop, holes: [] })
    else shapes.findLast(({ around }) => within(around, loop[0]!))?.holes.push(loop)
  }
  return shapes
}
