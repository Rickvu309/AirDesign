import { figureFacts as f } from "./facts.js"
import { type Point, dot } from "./camera.js"
import { type Piece, isRound } from "./depth.js"
import type { Prism } from "./prisms.js"
import { add, cross, scaled, sub, unit } from "./round.js"

type Tally = { work: number }

function solid(piece: Piece): readonly Point[] {
  if (isRound(piece)) return piece.points
  const prism: Prism = piece
  return [...prism.ring, ...prism.ring.map((point) => add(point, prism.along))]
}

function shrunk(points: readonly Point[]): readonly Point[] {
  const centre = scaled(points.reduce(add, [0, 0, 0]), 1 / points.length)
  return points.map((point) => add(centre, scaled(sub(point, centre), 1 - f.shrink)))
}

function support(points: readonly Point[], direction: Point, tally: Tally): Point {
  tally.work += points.length
  let best = points[0]!
  let most = -Infinity
  for (const point of points) {
    const along = dot(point, direction)
    if (along > most) [best, most] = [point, along]
  }
  return best
}

function solve(rows: readonly (readonly number[])[], values: readonly number[]): readonly number[] | undefined {
  const size = values.length
  const grid = rows.map((row, at) => [...row, values[at]!])
  for (let column = 0; column < size; column += 1) {
    let pivot = column
    for (let row = column + 1; row < size; row += 1)
      if (Math.abs(grid[row]![column]!) > Math.abs(grid[pivot]![column]!)) pivot = row
    if (Math.abs(grid[pivot]![column]!) < f.pivot) return undefined
    ;[grid[column], grid[pivot]] = [grid[pivot]!, grid[column]!]
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue
      const share = grid[row]![column]! / grid[column]![column]!
      for (let at = column; at <= size; at += 1) grid[row]![at]! -= share * grid[column]![at]!
    }
  }
  return grid.map((row, at) => row[size]! / row[at]!)
}

function nearest(simplex: readonly Point[]): { readonly point: Point; readonly kept: readonly Point[] } {
  let best: { point: Point; kept: Point[]; size: number } | undefined
  for (let mask = 1; mask < 1 << simplex.length; mask += 1) {
    const kept = simplex.filter((_, at) => (mask >> at) & 1)
    const base = kept[0]!
    const edges = kept.slice(1).map((point) => sub(point, base))
    const weights =
      edges.length === 0
        ? []
        : solve(
            edges.map((x) => edges.map((y) => dot(x, y))),
            edges.map((x) => -dot(x, base)),
          )
    if (weights === undefined) continue
    const first = 1 - weights.reduce((sum, each) => sum + each, 0)
    if (first < -f.level || weights.some((each) => each < -f.level)) continue
    const point = edges.reduce((sum, edge, at) => add(sum, scaled(edge, weights[at]!)), base)
    const size = dot(point, point)
    if (best === undefined || size < best.size - f.level * f.level) best = { point, kept, size }
  }
  return best ?? { point: simplex[0]!, kept: [simplex[0]!] }
}

function separate(a: readonly Point[], b: readonly Point[], tally: Tally): boolean {
  let v = sub(a[0]!, b[0]!)
  let simplex: readonly Point[] = []
  const scale = Math.max(1, ...a.map((point) => Math.hypot(...point)), ...b.map((point) => Math.hypot(...point)))
  const tiny = scale * f.close
  for (let round = 0; round < f.closeRounds; round += 1) {
    const square = dot(v, v)
    if (square <= tiny * tiny) return false
    const w = sub(support(a, scaled(v, -1), tally), support(b, v, tally))
    if (square - dot(v, w) <= square * f.close + tiny * tiny) return true
    tally.work += f.simplexWork
    const next = nearest([...simplex, w])
    v = next.point
    simplex = next.kept
    if (simplex.length === f.corners) return false
  }
  return dot(v, v) > tiny * tiny
}

const axisOf = (piece: Piece): Point => (isRound(piece) ? piece.axis : unit(piece.along))

function apartOn(a: readonly Point[], b: readonly Point[], axis: Point, tally: Tally) {
  if (Math.hypot(...axis) < f.level) return false
  tally.work += a.length + b.length
  let [aLow, aHigh, bLow, bHigh] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const point of a) {
    const along = dot(point, axis)
    ;[aLow, aHigh] = [Math.min(aLow, along), Math.max(aHigh, along)]
  }
  for (const point of b) {
    const along = dot(point, axis)
    ;[bLow, bHigh] = [Math.min(bLow, along), Math.max(bHigh, along)]
  }
  return aHigh <= bLow || bHigh <= aLow
}

function quickApart(a: Piece, b: Piece, x: readonly Point[], y: readonly Point[], tally: Tally) {
  const [p, q] = [axisOf(a), axisOf(b)]
  const middle = (points: readonly Point[]) => scaled(points.reduce(add, [0, 0, 0]), 1 / points.length)
  return [p, q, unit(cross(p, q)), unit(sub(middle(x), middle(y)))].some((axis) => apartOn(x, y, axis, tally))
}

const neighbours = (a: Piece, b: Piece) =>
  isRound(a) &&
  isRound(b) &&
  a.part === b.part &&
  (a.part.kind !== "pipe" || a.stations.some((station) => b.stations.includes(station)) || !a.pipe || !b.pipe)

export function sharedVolume(
  pieces: readonly Piece[],
  tally: Tally & { readonly limit: number },
): readonly [string, string] | "slow" | undefined {
  const solids = new Map<Piece, readonly Point[]>()
  const shapeOf = (piece: Piece) => {
    const known = solids.get(piece)
    if (known !== undefined) return known
    const made = shrunk(solid(piece))
    solids.set(piece, made)
    return made
  }
  if (!pieces.some(isRound)) return undefined
  const sorted = [...pieces].sort((a, b) => a.bounds[0][0] - b.bounds[0][0])
  for (let i = 0; i < sorted.length; i += 1) {
    const a = sorted[i]!
    const [[, ax1], [ay0, ay1], [az0, az1]] = a.bounds
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j]!
      const [[bx0], [by0, by1], [bz0, bz1]] = b.bounds
      tally.work += f.pairWork
      if (bx0 >= ax1 - f.slack) break
      if (!isRound(a) && !isRound(b)) continue
      if (by0 >= ay1 - f.slack || ay0 >= by1 - f.slack || bz0 >= az1 - f.slack || az0 >= bz1 - f.slack) continue
      if (neighbours(a, b)) continue
      const [x, y] = [shapeOf(a), shapeOf(b)]
      if (quickApart(a, b, x, y, tally)) continue
      if (!separate(x, y, tally)) return [a.part.name, b.part.name]
    }
    if (tally.work > tally.limit) return "slow"
  }
  return undefined
}
