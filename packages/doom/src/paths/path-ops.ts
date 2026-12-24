import { pathSegments } from "../layout/index.js"
import type { Point } from "../model/index.js"
import { band, type Cap, type Join } from "./band.js"
import { fitted } from "./fit.js"
import {
  free,
  ringArea,
  type Spend,
  subpathsOf,
  windingAt,
  type PathSegment,
  type Ring,
  type Subpath,
} from "./flatten.js"
import { resolve } from "./resolve.js"

export type PathOperation = "union" | "subtract" | "intersect" | "exclude" | "parity"
type StrokeEnds = {
  readonly join?: Join
  readonly cap?: Cap
  readonly miterLimit?: number
  readonly ribbons?: boolean
  readonly tolerance?: number
  readonly spend?: Spend
}
type ClipOptions = {
  readonly keep?: "inside" | "outside"
  readonly lines?: boolean
  readonly tolerance?: number
  readonly spend?: Spend
}

type Read = { readonly subpaths: Subpath[]; readonly flat: number; readonly fit: number; readonly digits: number }

function reach(segments: readonly PathSegment[]) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const s of segments) {
    if (s.kind === "close") continue
    for (const p of s.kind === "cubic" ? [s.c1, s.c2, s.to] : [s.to]) {
      left = Math.min(left, p.x)
      right = Math.max(right, p.x)
      top = Math.min(top, p.y)
      bottom = Math.max(bottom, p.y)
    }
  }
  const size = Math.max(right - left, bottom - top)
  return Number.isFinite(size) && size > 0 ? size : 0
}

function read(paths: readonly string[], tolerance?: number, spend = free): Read[] {
  spend(100 * paths.reduce((sum, d) => sum + d.length, 0))
  const parsed = paths.map((d) => pathSegments(d))
  const size = Math.max(0, ...parsed.map(reach))
  const flat = tolerance === undefined ? Math.max(size * 1e-4, 1e-9) : tolerance / 3
  const digits = Math.min(8, Math.max(0, Math.ceil(5 - Math.log10(size || 1))))
  return parsed.map((segments) => ({ subpaths: subpathsOf(segments, flat, spend), flat, fit: flat * 3, digits }))
}

const areas = (subpaths: readonly Subpath[]): Ring[] => subpaths.filter((s) => s.points.length > 2).map((s) => s.points)

function written(segments: readonly PathSegment[], digits: number) {
  const scale = 10 ** digits
  const n = (v: number) => String(Math.round(v * scale) / scale || 0)
  const p = (pt: Point) => n(pt.x) + " " + n(pt.y)
  return segments
    .map((s) =>
      s.kind === "close"
        ? "Z"
        : s.kind === "cubic"
          ? "C" + p(s.c1) + " " + p(s.c2) + " " + p(s.to)
          : (s.kind === "move" ? "M" : "L") + p(s.to),
    )
    .join("")
}

function perimeter(ring: Ring) {
  return ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]!
    return sum + Math.hypot(b.x - a.x, b.y - a.y)
  }, 0)
}

function shaped(rings: readonly Ring[], fit: number, digits: number, spend: Spend) {
  return written(
    rings
      .filter((ring) => (2 * Math.abs(ringArea(ring))) / perimeter(ring) >= fit)
      .flatMap((ring) => fitted(ring, true, fit, spend)),
    digits,
  )
}

function lined(lines: readonly Subpath[], fit: number, digits: number, spend = free) {
  return written(
    lines.flatMap((line) => fitted(line.points, line.closed, fit, spend)),
    digits,
  )
}

const rules: Record<PathOperation, (w: Int32Array) => boolean> = {
  union: (w) => w.some((v) => v !== 0),
  intersect: (w) => w.every((v) => v !== 0),
  subtract: (w) => w[0] !== 0 && w.every((v, i) => i === 0 || v === 0),
  exclude: (w) => w.reduce((odd, v) => (v !== 0 ? !odd : odd), false),
  parity: (w) => w.reduce((odd, v) => (v % 2 !== 0 ? !odd : odd), false),
}

export function combinePaths(
  operation: PathOperation,
  paths: readonly string[],
  tolerance?: number,
  spend = free,
): string {
  const operands = read(paths, tolerance, spend)
  const first = operands[0]
  if (!first) return ""
  return shaped(
    resolve(
      operands.map((o) => areas(o.subpaths)),
      rules[operation],
      spend,
    ),
    first.fit,
    first.digits,
    spend,
  )
}

function ends(options: StrokeEnds) {
  return { join: options.join ?? "round", cap: options.cap ?? "round", miterLimit: options.miterLimit ?? 4 }
}

const mostCrowded = 50_000
const mostTangled = 15_000
const together = 24
const merging = 4

function bunched<T>(list: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))
}

function lengthOf({ points }: Subpath) {
  return points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0)
}

function banded(
  lines: readonly Subpath[],
  reach: number,
  joins: ReturnType<typeof ends>,
  flat: number,
  spend: Spend,
  ribbons: boolean,
): Ring[] {
  const pieces = band(lines, reach, joins, flat, spend, ribbons)
  const length = lines.reduce((sum, line) => sum + lengthOf(line), 0)
  const count = ribbons ? pieces.reduce((sum, { ring }) => sum + ring.length, 0) / 4 : pieces.length
  if (count ** 2 * reach <= (ribbons ? mostTangled : mostCrowded) * length) return pieces.map(({ ring }) => ring)
  const whole = (rings: readonly Ring[]) => resolve([rings], (w) => w[0]! > 0, spend)
  const inOrder = pieces.toSorted((a, b) => a.along - b.along)
  let groups = bunched(inOrder, together).map((group) => whole(group.map(({ ring }) => ring)))
  while (groups.length > merging) groups = bunched(groups, merging).map((group) => whole(group.flat()))
  return groups.flat()
}

export function offsetPath(d: string, distance: number, options: StrokeEnds = {}): string {
  const { spend = free, ribbons = false } = options
  const [path] = read([d], options.tolerance, spend)
  if (!path || !Number.isFinite(distance)) return ""
  const region = resolve([areas(path.subpaths.filter((s) => s.closed))], (w) => w[0] !== 0, spend)
  const lines = path.subpaths.filter((s) => !s.closed)
  const reach = Math.abs(distance)
  const edge = banded(
    region.map((points) => ({ points, closed: true })),
    reach,
    ends(options),
    path.flat,
    spend,
    ribbons,
  )
  const strokes = banded(lines, reach, ends(options), path.flat, spend, ribbons)
  const rings =
    distance >= 0
      ? resolve([region, edge, strokes], (w) => w[0] !== 0 || w[1]! > 0 || w[2]! > 0, spend)
      : resolve([region, edge, strokes], (w) => (w[0] !== 0 && w[1]! <= 0) || w[2]! > 0, spend)
  return shaped(rings, path.fit, path.digits, spend)
}

function cutLines(lines: readonly Subpath[], rings: readonly Ring[], inside: boolean, spend: Spend): Subpath[] {
  const out: Subpath[] = []
  const edges = rings.flatMap((ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]!] as const))
  const keeps = (p: Point) => (windingAt(rings, p) !== 0) === inside
  for (const line of lines) {
    const points = line.closed ? [...line.points, line.points[0]!] : line.points
    let run: Point[] = []
    let cut = false
    const flush = () => {
      if (run.length > 1) out.push({ points: run, closed: false })
      run = []
    }
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!,
        b = points[i]!
      const stops = [0, 1]
      spend(200 + 10 * edges.length)
      for (const [c, e] of edges) {
        if (Math.max(c.x, e.x) < Math.min(a.x, b.x) || Math.min(c.x, e.x) > Math.max(a.x, b.x)) continue
        if (Math.max(c.y, e.y) < Math.min(a.y, b.y) || Math.min(c.y, e.y) > Math.max(a.y, b.y)) continue
        const r = { x: b.x - a.x, y: b.y - a.y },
          s = { x: e.x - c.x, y: e.y - c.y }
        const denominator = r.x * s.y - r.y * s.x
        if (denominator === 0) continue
        const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / denominator
        const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / denominator
        if (t > 0 && t < 1 && u >= 0 && u <= 1) stops.push(t)
      }
      stops.sort((x, y) => x - y)
      for (let k = 1; k < stops.length; k++) {
        const t0 = stops[k - 1]!,
          t1 = stops[k]!
        if (t1 - t0 < 1e-12) continue
        spend(200 + 10 * edges.length)
        const p0 = { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 }
        const p1 = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }
        if (keeps({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 })) {
          if (!run.length) run.push(p0)
          run.push(p1)
        } else {
          cut = true
          flush()
        }
      }
      if (stops.length > 2) cut = true
    }
    if (line.closed && !cut && run.length > 1) {
      out.push({ points: line.points, closed: true })
      run = []
    }
    flush()
  }
  return out
}

export function clipPath(d: string, outline: string, options: ClipOptions = {}): string {
  const { spend = free } = options
  const [path, clip] = read([d, outline], options.tolerance, spend)
  if (!path || !clip) return ""
  const inside = options.keep !== "outside"
  if (options.lines) {
    const rings = resolve([areas(clip.subpaths)], (w) => w[0] !== 0, spend)
    return lined(cutLines(path.subpaths, rings, inside, spend), path.fit, path.digits, spend)
  }
  const rings = areas(clip.subpaths)
  const groups = grouped(pathSegments(d)).map((segments) => {
    const subs = subpathsOf(segments, path.flat, spend)
    const points = subs.flatMap((sub) => sub.points)
    return { segments, subs, points, box: boxOf(points) }
  })
  const edges = rings.flatMap((ring) => ring.map((a, i) => boxOf([a, ring[(i + 1) % ring.length]!])))
  const order = groups.map((_, i) => i).sort((i, j) => groups[i]!.box.left - groups[j]!.box.left)
  const crowded = new Set<number>()
  order.forEach((i, k) => {
    for (let m = k + 1; m < order.length && groups[order[m]!]!.box.left <= groups[i]!.box.right; m++) {
      spend(20)
      if (!meets(groups[i]!.box, groups[order[m]!]!.box)) continue
      crowded.add(i)
      crowded.add(order[m]!)
    }
  })
  const kept: PathSegment[] = []
  const cut: Ring[] = []
  groups.forEach((group, i) => {
    spend(2_000 + 20 * edges.length)
    if (group.subs.length !== 1 || crowded.has(i) || edges.some((edge) => meets(edge, group.box)))
      cut.push(...areas(group.subs))
    else if (group.points.length > 2 && (windingAt(rings, group.points[0]!) !== 0) === inside)
      for (const segment of group.segments) kept.push(segment)
  })
  const rest = shaped(
    resolve([cut, rings], (w) => w[0] !== 0 && (w[1] !== 0) === inside, spend),
    path.fit,
    path.digits,
    spend,
  )
  return written(kept, path.digits) + rest
}

type Box = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

function boxOf(points: readonly Point[]): Box {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  for (const { x, y } of points) {
    box.left = Math.min(box.left, x)
    box.top = Math.min(box.top, y)
    box.right = Math.max(box.right, x)
    box.bottom = Math.max(box.bottom, y)
  }
  return box
}

const meets = (a: Box, b: Box) => a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom

function grouped(segments: readonly PathSegment[]) {
  const groups: PathSegment[][] = []
  for (const s of segments) {
    if (s.kind === "move" || !groups.length) groups.push([])
    groups.at(-1)!.push(s)
  }
  return groups
}

export function simplifyPath(d: string, tolerance: number): string {
  const [path] = read([d], tolerance)
  if (!path) return ""
  return lined(path.subpaths, tolerance, path.digits)
}

export function pathHolds(d: string): (point: Point) => boolean {
  const [path] = read([d])
  const rings = path === undefined ? [] : areas(path.subpaths)
  return (point) => windingAt(rings, point) !== 0
}

export function pathIslands(d: string): string[] {
  const segments = pathSegments(d)
  const [path] = read([d])
  if (!path) return []
  const shapes = grouped(segments).map((segments) => {
    const [sub] = subpathsOf(segments, path.flat)
    const closed = segments.at(-1)?.kind === "close" && sub !== undefined && sub.points.length > 2
    return { segments, ring: closed ? sub.points : undefined, area: closed ? ringArea(sub.points) : 0 }
  })
  const owner = shapes.map((shape, i) => {
    if (!shape.ring || shape.area >= 0) return i
    let best = i,
      smallest = Infinity
    shapes.forEach((other, j) => {
      if (other.ring && other.area > 0 && other.area < smallest && windingAt([other.ring], shape.ring![0]!) !== 0) {
        best = j
        smallest = other.area
      }
    })
    return best
  })
  const islands = new Map<number, PathSegment[]>()
  shapes.forEach((shape, i) => {
    const list = islands.get(owner[i]!) ?? []
    list.push(...shape.segments)
    islands.set(owner[i]!, list)
  })
  return [...islands.values()].map((segments) => written(segments, path.digits))
}
