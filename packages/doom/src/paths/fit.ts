import type { Point } from "../model/index.js"
import { free, type PathSegment, type Spend } from "./flatten.js"

const cornerCos = Math.cos((50 * Math.PI) / 180)

const sub = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: Point, b: Point) => ({ x: a.x + b.x, y: a.y + b.y })
const times = (a: Point, k: number) => ({ x: a.x * k, y: a.y * k })
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
const unit = (a: Point) => {
  const length = Math.hypot(a.x, a.y)
  return length > 0 ? { x: a.x / length, y: a.y / length } : { x: 0, y: 0 }
}

function bezier(c: readonly Point[], t: number): Point {
  const u = 1 - t
  return {
    x: u * u * u * c[0]!.x + 3 * u * u * t * c[1]!.x + 3 * u * t * t * c[2]!.x + t * t * t * c[3]!.x,
    y: u * u * u * c[0]!.y + 3 * u * u * t * c[1]!.y + 3 * u * t * t * c[2]!.y + t * t * t * c[3]!.y,
  }
}

function lengths(points: readonly Point[]) {
  const u = [0]
  for (let i = 1; i < points.length; i++)
    u.push(u[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y))
  const total = u.at(-1)!
  return u.map((v) => (total > 0 ? v / total : 0))
}

function generate(points: readonly Point[], u: readonly number[], t1: Point, t2: Point): Point[] {
  const first = points[0]!,
    last = points.at(-1)!
  let c00 = 0,
    c01 = 0,
    c11 = 0,
    x0 = 0,
    x1 = 0
  points.forEach((p, i) => {
    const t = u[i]!,
      s = 1 - t
    const b0 = s * s * s,
      b1 = 3 * s * s * t,
      b2 = 3 * s * t * t,
      b3 = t * t * t
    const a1 = times(t1, b1),
      a2 = times(t2, b2)
    c00 += dot(a1, a1)
    c01 += dot(a1, a2)
    c11 += dot(a2, a2)
    const rest = sub(p, add(times(first, b0 + b1), times(last, b2 + b3)))
    x0 += dot(a1, rest)
    x1 += dot(a2, rest)
  })
  const det = c00 * c11 - c01 * c01
  const chord = Math.hypot(last.x - first.x, last.y - first.y)
  let left = det === 0 ? 0 : (x0 * c11 - x1 * c01) / det
  let right = det === 0 ? 0 : (c00 * x1 - c01 * x0) / det
  if (left < chord * 1e-6 || right < chord * 1e-6 || left > chord * 3 || right > chord * 3) left = right = chord / 3
  return [first, add(first, times(t1, left)), add(last, times(t2, right)), last]
}

function worst(points: readonly Point[], c: readonly Point[], u: readonly number[]) {
  let error = 0,
    at = Math.floor(points.length / 2)
  const last = points.length - 1
  for (let i = 0; i < last; i++) {
    const a = points[i]!,
      b = points[i + 1]!
    const half = bezier(c, (u[i]! + u[i + 1]!) / 2)
    const m = (half.x - (a.x + b.x) / 2) ** 2 + (half.y - (a.y + b.y) / 2) ** 2
    const p = i > 0 ? bezier(c, u[i]!) : a
    const e = i > 0 ? (p.x - a.x) ** 2 + (p.y - a.y) ** 2 : 0
    if (Math.max(m, e) > error) {
      error = Math.max(m, e)
      at = Math.min(last - 1, Math.max(1, e >= m ? i : i + (i === 0 ? 1 : 0)))
    }
  }
  return { error, at }
}

function newton(c: readonly Point[], p: Point, t: number) {
  const q = bezier(c, t)
  const d1 = [0, 1, 2].map((i) => times(sub(c[i + 1]!, c[i]!), 3))
  const d2 = [0, 1].map((i) => times(sub(d1[i + 1]!, d1[i]!), 2))
  const s = 1 - t
  const q1 = add(add(times(d1[0]!, s * s), times(d1[1]!, 2 * s * t)), times(d1[2]!, t * t))
  const q2 = add(times(d2[0]!, s), times(d2[1]!, t))
  const diff = sub(q, p)
  const denominator = dot(q1, q1) + dot(diff, q2)
  return denominator === 0 ? t : Math.min(1, Math.max(0, t - dot(diff, q1) / denominator))
}

function straight(points: readonly Point[], tolerance: number) {
  const a = points[0]!,
    b = points.at(-1)!
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length === 0) return false
  return points.every((p) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length <= tolerance)
}

function fitRun(points: readonly Point[], t1: Point, t2: Point, tolerance: number, out: PathSegment[], spend: Spend) {
  spend(400 * points.length)
  const last = points.at(-1)!
  if (points.length === 2 || straight(points, tolerance)) {
    out.push({ kind: "line", to: last })
    return
  }
  let u = lengths(points)
  let c = generate(points, u, t1, t2)
  let { error, at } = worst(points, c, u)
  const limit = tolerance * tolerance
  for (let round = 0; error > limit && error < limit * 16 && round < 4; round++) {
    spend(600 * points.length)
    u = u.map((t, i) => newton(c, points[i]!, t))
    c = generate(points, u, t1, t2)
    ;({ error, at } = worst(points, c, u))
  }
  if (error <= limit) {
    out.push({ kind: "cubic", c1: c[1]!, c2: c[2]!, to: last })
    return
  }
  const middle = unit(sub(points[at - 1]!, points[at + 1]!))
  fitRun(points.slice(0, at + 1), t1, middle, tolerance, out, spend)
  fitRun(points.slice(at), times(middle, -1), t2, tolerance, out, spend)
}

function corner(a: Point, b: Point, c: Point) {
  return dot(unit(sub(b, a)), unit(sub(c, b))) < cornerCos
}

export function fitted(raw: readonly Point[], closed: boolean, tolerance: number, spend: Spend = free): PathSegment[] {
  spend(200 * raw.length)
  const points = raw.filter((p, i) => i === 0 || p.x !== raw[i - 1]!.x || p.y !== raw[i - 1]!.y)
  if (closed && points.length > 1 && points[0]!.x === points.at(-1)!.x && points[0]!.y === points.at(-1)!.y)
    points.pop()
  if (points.length < 2) return []
  const n = points.length
  const corners = points.map((p, i) =>
    closed
      ? corner(points[(i + n - 1) % n]!, p, points[(i + 1) % n]!)
      : i === 0 || i === n - 1 || corner(points[i - 1]!, p, points[i + 1]!),
  )
  let start = corners.indexOf(true)
  const smooth = start < 0
  if (smooth) start = 0
  const loop = closed ? [...points.slice(start), ...points.slice(0, start), points[start]!] : points
  const marks = closed ? [...corners.slice(start), ...corners.slice(0, start), true] : corners
  if (smooth) marks[0] = marks[marks.length - 1] = true
  const out: PathSegment[] = [{ kind: "move", to: loop[0]! }]
  let from = 0
  for (let i = 1; i < loop.length; i++) {
    if (!marks[i]) continue
    const run = loop.slice(from, i + 1)
    const t1 = smooth && from === 0 ? unit(sub(loop[1]!, loop.at(-2)!)) : unit(sub(run[1]!, run[0]!))
    const t2 = smooth && i === loop.length - 1 ? times(t1, -1) : unit(sub(run.at(-2)!, run.at(-1)!))
    fitRun(run, t1, t2, tolerance, out, spend)
    from = i
  }
  if (closed) {
    const end = out.at(-1)!
    if (end.kind === "line") out.pop()
    out.push({ kind: "close" })
  }
  return out
}
