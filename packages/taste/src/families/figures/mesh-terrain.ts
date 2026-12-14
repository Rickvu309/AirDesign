import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { type Emit, type Vertex, quad, refuse, unit } from "./mesh-math.js"
import type { Shape } from "./mesh-machine-kit.js"

export const terrainFields = ["size", "heights", "base"]

const terrainFacts = counts({
  fewest: 2,
  most: 65,
  drawn: 96,
  half: 0.5,
  baseDepth: 10,
  pull: 3,
  push: 4,
  ease: 5,
})

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= figureFacts.reach

function sizeOf(shape: Shape): readonly [number, number] {
  const size = shape.size
  if (!Array.isArray(size) || size.length !== 2 || !size.every((v: unknown) => finite(v) && v >= figureFacts.smallest))
    refuse(
      `a terrain needs size as [width, depth], each from ${String(figureFacts.smallest)} to ${String(figureFacts.reach)}`,
    )
  return [size[0] as number, size[1] as number]
}

function heightsOf(shape: Shape): readonly (readonly number[])[] {
  const rows = shape.heights
  const span = `${String(terrainFacts.fewest)} to ${String(terrainFacts.most)}`
  if (
    !Array.isArray(rows) ||
    rows.length < terrainFacts.fewest ||
    rows.length > terrainFacts.most ||
    !rows.every((row: unknown) => Array.isArray(row))
  )
    refuse(`a terrain needs heights as a list of ${span} rows, each a list of ${span} heights from front to back`)
  const width = (rows[0] as unknown[]).length
  return rows.map((row: unknown[], j) => {
    if (row.length < terrainFacts.fewest || row.length > terrainFacts.most)
      refuse(
        `a terrain needs each heights row as a list of ${span} heights, but row ${String(j + 1)} has ${String(row.length)}`,
      )
    if (row.length !== width)
      refuse(
        `terrain heights row ${String(j + 1)} has ${String(row.length)} heights, row 1 has ${String(width)}: give every row the same count`,
      )
    return row.map((value, i) => {
      if (!finite(value))
        refuse(
          `terrain heights row ${String(j + 1)} height ${String(i + 1)} is not a number from -${String(figureFacts.reach)} to ${String(figureFacts.reach)}`,
        )
      return value
    })
  })
}

function spline(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t
  return (
    terrainFacts.half *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - terrainFacts.ease * p1 + terrainFacts.push * p2 - p3) * t2 +
      (terrainFacts.pull * p1 - p0 - terrainFacts.pull * p2 + p3) * t2 * t)
  )
}

function along(line: readonly number[], at: number) {
  const last = line.length - 1
  const i = Math.min(Math.floor(at), last - 1)
  const t = at - i
  const get = (k: number) => (k < 0 ? 2 * line[0]! - line[1]! : k > last ? 2 * line[last]! - line[last - 1]! : line[k]!)
  return spline(get(i - 1), get(i), get(i + 1), get(i + 2), t)
}

export function terrain(shape: Shape, emit: Emit): void {
  const [width, depth] = sizeOf(shape)
  const heights = heightsOf(shape)
  const low = Math.min(...heights.flat())
  const base =
    shape.base === undefined ? low - Math.min(width, depth) / terrainFacts.baseDepth : (shape.base as unknown)
  if (!finite(base))
    refuse(`a terrain needs base as a number from -${String(figureFacts.reach)} to ${String(figureFacts.reach)}`)
  if (base >= low - figureFacts.smallest)
    refuse(
      `a terrain's base ${String(base)} sits above the lowest height ${String(low)}: lower base below ${String(low)}`,
    )
  const rows = heights.length,
    columns = heights[0]!.length
  const cell = Math.max(width, depth) / terrainFacts.drawn
  const fx = Math.max(1, Math.round(width / (columns - 1) / cell))
  const fy = Math.max(1, Math.round(depth / (rows - 1) / cell))
  const nx = (columns - 1) * fx,
    ny = (rows - 1) * fy
  const xs = Array.from({ length: nx + 1 }, (_, i) => -width / 2 + (width * i) / nx)
  const ys = Array.from({ length: ny + 1 }, (_, j) => -depth / 2 + (depth * j) / ny)
  const byColumn = heights.map((row) => Array.from({ length: nx + 1 }, (_, i) => along(row, i / fx)))
  const grid = Array.from({ length: ny + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) =>
      along(
        byColumn.map((row) => row[i]!),
        j / fy,
      ),
    ),
  )
  const h = (i: number, j: number) => grid[j]![i]!
  const top = (i: number, j: number): Vertex => {
    const i0 = Math.max(i - 1, 0),
      i1 = Math.min(i + 1, nx),
      j0 = Math.max(j - 1, 0),
      j1 = Math.min(j + 1, ny)
    const gx = (h(i1, j) - h(i0, j)) / (xs[i1]! - xs[i0]!)
    const gy = (h(i, j1) - h(i, j0)) / (ys[j1]! - ys[j0]!)
    return { p: [xs[i]!, ys[j]!, h(i, j)], n: unit([-gx, -gy, 1]) }
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) quad(emit, top(i, j), top(i + 1, j), top(i + 1, j + 1), top(i, j + 1))
  const rim: { i: number; j: number; n: Point }[] = [
    ...xs.slice(0, nx).map((_, i) => ({ i, j: 0, n: [0, -1, 0] as Point })),
    ...ys.slice(0, ny).map((_, j) => ({ i: nx, j, n: [1, 0, 0] as Point })),
    ...xs.slice(0, nx).map((_, k) => ({ i: nx - k, j: ny, n: [0, 1, 0] as Point })),
    ...ys.slice(0, ny).map((_, k) => ({ i: 0, j: ny - k, n: [-1, 0, 0] as Point })),
  ]
  const down: Point = [0, 0, -1]
  const centre: Vertex = { p: [0, 0, base], n: down }
  rim.forEach((from, k) => {
    const to = rim[(k + 1) % rim.length]!
    const n = from.n
    const at = (i: number, j: number, z: number): Vertex => ({ p: [xs[i]!, ys[j]!, z], n })
    quad(
      emit,
      at(from.i, from.j, h(from.i, from.j)),
      at(to.i, to.j, h(to.i, to.j)),
      at(to.i, to.j, base),
      at(from.i, from.j, base),
    )
    const floor = (i: number, j: number): Vertex => ({ p: [xs[i]!, ys[j]!, base], n: down })
    emit(centre, floor(to.i, to.j), floor(from.i, from.j))
  })
}
