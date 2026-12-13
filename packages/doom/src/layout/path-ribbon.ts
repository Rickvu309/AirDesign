import { limits, type Point } from "../model/index.js"
import type { PathSegment } from "./path-segments.js"

type Profile = {
  readonly attack: number
  readonly release: number
  readonly swell: number
  readonly bend: number
  readonly grain: number
  readonly bands: readonly (readonly [offset: number, width: number, skip: number])[]
}
type Station = Point & { distance: number; width: number | undefined; knot: boolean }

function direction(a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y
  const span = Math.hypot(x, y) || 1
  return { x: x / span, y: y / span }
}

function pressure(points: Station[], closed: boolean, profile: Profile, width: number) {
  const length = points.at(-1)!.distance
  const normals = points.map((p, i) => {
    const prev = points[i - 1] ?? (closed ? points.at(-2)! : p)
    const next = points[i + 1] ?? (closed ? points[1]! : p)
    const a = direction(prev, p),
      b = direction(p, next)
    const dot = a.x * b.x + a.y * b.y
    const turn = Math.hypot(a.x - b.x, a.y - b.y)
    const normal = { x: -(a.y + b.y) / Math.max(0.5, 1 + dot), y: (a.x + b.x) / Math.max(0.5, 1 + dot) }
    const t = p.distance / length
    const lift = closed ? 1 : Math.min(1, t / profile.attack, (1 - t) / profile.release)
    const belly = closed ? 1 : 1 - profile.swell * (1 - Math.sin(Math.PI * t ** 0.78))
    const span = Math.hypot(p.x - prev.x, p.y - prev.y) + Math.hypot(next.x - p.x, next.y - p.y)
    const bend = prev === p || next === p ? 0 : Math.min(1, ((turn * length) / Math.max(width, span)) * 0.28)
    return { ...normal, width: width * lift * (2 - lift) * (belly + profile.bend * bend) }
  })
  let from = 0
  for (const [i, p] of points.entries()) {
    if (!p.knot || !i) continue
    const start = points[from]!
    if (start.width !== undefined || p.width !== undefined) {
      const a = start.width ?? normals[from]!.width,
        b = p.width ?? normals[i]!.width
      for (let j = from; j <= i; j++) {
        const t = (points[j]!.distance - start.distance) / (p.distance - start.distance)
        normals[j]!.width = a + (b - a) * t
      }
    }
    from = i
  }
  if (closed) normals[normals.length - 1] = normals[0]!
  return normals
}

function ribbons(points: Station[], closed: boolean, profile: Profile, width: number, random: () => number) {
  const normals = pressure(points, closed, profile, width)
  const out: PathSegment[][] = []
  const bands = profile.bands.length ? profile.bands : [[0, 1, 0] as const]
  for (const [band, [offset, weight, skip]] of bands.entries()) {
    const left: Point[] = [],
      right: Point[] = []
    function finish() {
      if (left.length > 1) {
        const edge = left.concat(right.reverse())
        out.push([
          { kind: "move", to: edge[0]! },
          ...edge.slice(1).map((to) => ({ kind: "line" as const, to })),
          { kind: "close" },
        ])
      }
      left.length = right.length = 0
    }
    let gap = 0
    for (const [i, p] of points.entries()) {
      const n = normals[i]!
      const cut = skip > 0 && gap === 0 && left.length > 1 && random() < skip
      if (p.width !== undefined) gap = 0
      else if (cut) gap = 1 + Math.floor(random() * 3)
      const r = profile.grain * (random() - 0.5)
      const center = offset + r * weight
      const half = gap > 0 ? 0 : (weight * (1 + r)) / 2
      const side = (k: number) => ({ x: p.x + n.x * n.width * k, y: p.y + n.y * n.width * k })
      const a = side(p.width !== undefined && band === bands.length - 1 ? 0.5 : center + half)
      const b = side(p.width !== undefined && band === 0 ? -0.5 : center - half)
      if (gap === 0 || left.length || gap === 1) {
        left.push(a)
        right.push(b)
      }
      if (gap > 0 || left.length === 100) {
        finish()
        if (!gap || gap === 1) {
          left.push(a)
          right.push(b)
        }
      }
      if (gap > 0) gap--
    }
    finish()
  }
  return out
}

export function pathRibbon(
  segments: readonly PathSegment[],
  profile: Profile,
  width: number,
  seed: number,
  widths?: readonly (number | undefined)[],
): PathSegment[][] {
  const result: PathSegment[][] = []
  let points: Station[] = []
  let count = 0
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function finish(closed: boolean) {
    if (points.length > 1) result.push(...ribbons(points, closed, profile, width, random))
    points = []
  }
  for (const [i, s] of segments.entries()) {
    if (s.kind === "move") {
      finish(false)
      points.push({ ...s.to, distance: 0, width: widths?.[i], knot: true })
      continue
    }
    const a = points.at(-1)
    if (!a) return []
    const b = s.kind === "close" ? points[0]! : s.to
    const w = widths?.[i]
    const distance = Math.hypot(b.x - a.x, b.y - a.y)
    const error = (p: Point, q: Point, r: Point) => Math.hypot(p.x - 2 * q.x + r.x, p.y - 2 * q.y + r.y)
    const curve = s.kind === "cubic" ? Math.max(error(a, s.c1, s.c2), error(s.c1, s.c2, b)) : 0
    const single = points.length === 1 && (!segments[i + 1] || segments[i + 1]!.kind === "move")
    const detail = Math.ceil(Math.sqrt(curve / Math.max(0.005, width * 0.018)))
    const steps = Math.ceil(distance / (width * (profile.grain ? 0.76 : 2)))
    const samples = Math.max(detail, Math.min(profile.grain ? 96 : 36, Math.max(single ? 16 : 2, steps)))
    count += samples
    if (!Number.isFinite(count) || count > limits.svgElements) return []
    for (let j = 1; j <= samples; j++) {
      const t = j / samples,
        u = 1 - t
      const at = (key: "x" | "y") =>
        s.kind === "cubic"
          ? u * u * u * a[key] + 3 * u * u * t * s.c1[key] + 3 * u * t * t * s.c2[key] + t * t * t * b[key]
          : u * a[key] + t * b[key]
      const x = at("x"),
        y = at("y")
      const prev = points.at(-1)!
      const step = Math.hypot(x - prev.x, y - prev.y)
      if (!Number.isFinite(step)) return []
      if (!step) continue
      points.push({ x, y, distance: prev.distance + step, width: j === samples ? w : undefined, knot: j === samples })
    }
    if (s.kind === "close") finish(true)
  }
  finish(false)
  return result
}
