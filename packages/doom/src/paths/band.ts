import type { Point } from "../model/index.js"
import { ringArea, type Ring, type Spend, type Subpath } from "./flatten.js"

export type Join = "round" | "miter" | "bevel"
export type Cap = "round" | "butt" | "square"
export type Piece = { readonly ring: Ring; readonly along: number }
type Ends = { readonly join: Join; readonly cap: Cap; readonly miterLimit: number }

const at = (p: Point, d: Point, k: number) => ({ x: p.x + d.x * k, y: p.y + d.y * k })
const positive = (ring: Point[]): Ring => (ringArea(ring) < 0 ? ring.reverse() : ring)

function arc(center: Point, radius: number, from: number, sweep: number, tolerance: number) {
  const step = 2 * Math.acos(Math.max(-1, 1 - Math.min(tolerance, radius) / radius))
  const count = Math.min(256, Math.max(2, Math.ceil(Math.abs(sweep) / step)))
  return Array.from({ length: count + 1 }, (_, i) => {
    const angle = from + (sweep * i) / count
    return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) }
  })
}

function cap(out: Ring[], end: Point, toward: Point, half: number, kind: Cap, tolerance: number) {
  const normal = { x: -toward.y, y: toward.x }
  if (kind === "round") out.push(positive(arc(end, half, Math.atan2(normal.y, normal.x), -Math.PI, tolerance)))
  if (kind === "square")
    out.push(
      positive([
        at(end, normal, half),
        at(at(end, normal, half), toward, half),
        at(at(end, normal, -half), toward, half),
        at(end, normal, -half),
      ]),
    )
}

function joint(out: Ring[], v: Point, d1: Point, d2: Point, half: number, ends: Ends, tolerance: number) {
  const cross = d1.x * d2.y - d1.y * d2.x
  const dot = d1.x * d2.x + d1.y * d2.y
  if (Math.abs(cross) < 1e-12 && dot > 0) return
  const side = cross > 0 ? -1 : 1
  const o1 = { x: -d1.y * side, y: d1.x * side }
  const o2 = { x: -d2.y * side, y: d2.x * side }
  const p1 = at(v, o1, half),
    p2 = at(v, o2, half)
  if (ends.join === "round") {
    const from = Math.atan2(o1.y, o1.x)
    let sweep = Math.atan2(o2.y, o2.x) - from
    while (sweep > Math.PI) sweep -= 2 * Math.PI
    while (sweep <= -Math.PI) sweep += 2 * Math.PI
    if (Math.abs(cross) < 1e-12) sweep = -o1.y * d1.x + o1.x * d1.y > 0 ? Math.PI : -Math.PI
    out.push(positive([v, ...arc(v, half, from, sweep, tolerance)]))
    return
  }
  const u = { x: o1.x + o2.x, y: o1.y + o2.y }
  const length2 = u.x * u.x + u.y * u.y
  if (ends.join === "miter" && length2 > 1e-12 && 2 / Math.sqrt(length2) <= ends.miterLimit)
    out.push(positive([v, p1, at(v, u, (2 * half) / length2), p2]))
  else out.push(positive([v, p1, p2]))
}

function smoothBends(
  points: readonly Point[],
  dirs: readonly Point[],
  closed: boolean,
  half: number,
  tolerance: number,
  aims: Subpath["aims"],
): (Point | undefined)[] {
  const count = dirs.length
  const bends: (Point | undefined)[] = points.map(() => undefined)
  const room = dirs.map((_, i) => {
    const [a, b] = [points[i]!, points[(i + 1) % points.length]!]
    return Math.hypot(b.x - a.x, b.y - a.y)
  })
  for (const [aim, i, side] of closed
    ? []
    : ([
        [aims?.[0], 0, 0],
        [aims?.[1], count, count - 1],
      ] as const)) {
    const dot = aim === undefined ? 0 : aim.x * dirs[side]!.x + aim.y * dirs[side]!.y
    const lost = half * Math.sqrt(1 / (dot * dot) - 1)
    if (aim === undefined || dot <= 0 || !(lost < room[side]!)) continue
    room[side]! -= lost
    bends[i] = { x: -aim.y, y: aim.x }
  }
  for (let i = closed ? 0 : 1; i < count; i++) {
    const before = (i + count - 1) % count
    const [d1, d2] = [dirs[before]!, dirs[i]!]
    const dot = d1.x * d2.x + d1.y * d2.y
    if (dot <= 0) continue
    const grow = 1 / (1 + dot)
    const lost = half * Math.sqrt((1 - dot) * grow)
    if (half * (Math.sqrt(2 * grow) - 1) > tolerance || lost >= room[before]! || lost >= room[i]!) continue
    room[before]! -= lost
    room[i]! -= lost
    bends[i] = { x: -(d1.y + d2.y) * grow, y: (d1.x + d2.x) * grow }
  }
  return bends
}

const aheadOf = (bend: Point | undefined, d: Point) => (bend === undefined ? d : { x: bend.y, y: -bend.x })

function edgeAt(p: Point, d: Point, bend: Point | undefined, half: number): readonly [Point, Point] {
  const normal = bend ?? { x: -d.y, y: d.x }
  return [at(p, normal, half), at(p, normal, -half)]
}

export function band(
  lines: readonly Subpath[],
  half: number,
  ends: Ends,
  tolerance: number,
  spend: Spend,
  ribbons: boolean,
): Piece[] {
  const pieces: Piece[] = []
  let passed = 0
  for (const line of lines) {
    const out: Ring[] = []
    const place = (along: number) => {
      for (const ring of out.splice(0)) {
        spend(300 * ring.length)
        pieces.push({ ring, along: passed + along })
      }
    }
    const points = line.points.filter(
      (p, i) => i === 0 || p.x !== line.points[i - 1]!.x || p.y !== line.points[i - 1]!.y,
    )
    if (line.closed && points.length > 1 && points[0]!.x === points.at(-1)!.x && points[0]!.y === points.at(-1)!.y)
      points.pop()
    if (points.length === 1) {
      if (ends.cap !== "butt") {
        cap(out, points[0]!, { x: 1, y: 0 }, half, ends.cap, tolerance)
        cap(out, points[0]!, { x: -1, y: 0 }, half, ends.cap, tolerance)
        place(0)
        passed += 1
      }
      continue
    }
    const closed = line.closed && points.length > 2
    const n = points.length
    const count = closed ? n : n - 1
    const dirs = Array.from({ length: count }, (_, i) => {
      const a = points[i]!,
        b = points[(i + 1) % n]!
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    })
    const bends = ribbons ? smoothBends(points, dirs, closed, half, tolerance, line.aims) : []
    for (let i = 0; i < count;) {
      const first = i
      const ribbon = [edgeAt(points[i]!, dirs[i]!, bends[i], half)]
      do {
        i += 1
        ribbon.push(edgeAt(points[i % n]!, dirs[i - 1]!, bends[i % n], half))
      } while (i < count && bends[i] !== undefined)
      out.push(positive([...ribbon.map(([left]) => left), ...ribbon.map(([, right]) => right).reverse()]))
      place(first)
    }
    for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
      if (bends[i] !== undefined) continue
      joint(out, points[i]!, dirs[(i + count - 1) % count]!, dirs[i]!, half, ends, tolerance)
      place(i)
    }
    if (!closed) {
      const back = aheadOf(bends[0], dirs[0]!)
      cap(out, points[0]!, { x: -back.x, y: -back.y }, half, ends.cap, tolerance)
      place(0)
      cap(out, points.at(-1)!, aheadOf(bends[count], dirs.at(-1)!), half, ends.cap, tolerance)
      place(count - 1)
    }
    passed += count
  }
  return pieces
}
