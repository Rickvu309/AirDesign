import type { pathSegments } from "../layout/index.js"
import type { Point } from "../model/index.js"

export type PathSegment = ReturnType<typeof pathSegments>[number]
export type Ring = readonly Point[]
type Aims = readonly [first: Point | undefined, last: Point | undefined]
export type Subpath = { readonly points: readonly Point[]; readonly closed: boolean; readonly aims?: Aims }

export type Spend = (work: number) => void
export const free: Spend = () => {}

const pieceLimit = 1_000

function cubicPoints(from: Point, c1: Point, c2: Point, to: Point, tolerance: number, out: Point[], spend: Spend) {
  const bend = Math.max(
    Math.hypot(from.x - 2 * c1.x + c2.x, from.y - 2 * c1.y + c2.y),
    Math.hypot(c1.x - 2 * c2.x + to.x, c1.y - 2 * c2.y + to.y),
  )
  const count = Math.min(pieceLimit, Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / tolerance))))
  spend(300 * count)
  for (let i = 1; i <= count; i++) {
    const t = i / count
    const u = 1 - t
    const a = u * u * u,
      b = 3 * u * u * t,
      c = 3 * u * t * t,
      d = t * t * t
    out.push(
      i === count
        ? to
        : { x: a * from.x + b * c1.x + c * c2.x + d * to.x, y: a * from.y + b * c1.y + c * c2.y + d * to.y },
    )
  }
}

function aimed(points: readonly Point[]): Point | undefined {
  const [from] = points
  const to = points.find((p) => p.x !== from!.x || p.y !== from!.y)
  if (to === undefined) return undefined
  const [x, y] = [to.x - from!.x, to.y - from!.y]
  const length = Math.hypot(x, y)
  return { x: x / length, y: y / length }
}

export function subpathsOf(segments: readonly PathSegment[], tolerance: number, spend = free): Subpath[] {
  spend(200 * segments.length)
  const out: Subpath[] = []
  let points: Point[] = []
  let start: Point | undefined
  let aims: Aims = [undefined, undefined]
  const finish = (closed: boolean) => {
    if (points.length > 1) out.push({ points, closed, aims })
    points = []
    aims = [undefined, undefined]
  }
  for (const s of segments) {
    if (s.kind === "move") {
      finish(false)
      start = s.to
      points = [s.to]
    } else if (s.kind === "close") {
      finish(true)
      if (start) points = [start]
    } else {
      if (!points.length) points = [start ?? { x: 0, y: 0 }]
      const pen = points.at(-1)!
      const back = s.kind === "cubic" ? aimed([s.to, s.c2, s.c1, pen]) : undefined
      aims = [
        points.length === 1 && s.kind === "cubic" ? aimed([pen, s.c1, s.c2, s.to]) : aims[0],
        back && { x: -back.x, y: -back.y },
      ]
      if (s.kind === "cubic") cubicPoints(pen, s.c1, s.c2, s.to, tolerance, points, spend)
      else points.push(s.to)
    }
  }
  finish(false)
  return out
}

export function ringArea(ring: Ring) {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

export function windingAt(rings: readonly Ring[], p: Point) {
  let winding = 0
  for (const ring of rings)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      if (a.y > p.y === b.y > p.y) continue
      const x = a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)
      if (x > p.x) winding += b.y > a.y ? 1 : -1
    }
  return winding
}
