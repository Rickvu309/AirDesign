import { limits, type Point } from "@airdesign/doom"
import { charged } from "./call-budget.js"
import type { Segment } from "./path-box.js"
import { packPasses } from "./vector-path.js"

const kinds = ["dots", "diamonds", "stipple", "dashes", "hatch", "crosshatch", "speed"]
const keys = ["kind", "pitch", "width", "endWidth", "angle"]
const effects = ["focus", "burst", "flash", "shock", "gloom", "sparkle"] as const
const focusKeys = ["kind", "center", "radius", "count", "width", "angle"]
type Screen = { kind: string; pitch: number; width: number; endWidth: number; angle: number }
type Focus = {
  kind: (typeof effects)[number]
  center: Point
  radius: number
  count: number
  width: number
  angle: number
}
type Tone = Screen | Focus
type Edge = { a: Point; b: Point; margin: number }

function readFocus(raw: object): Focus | undefined {
  if (Object.keys(raw).some((k) => !focusKeys.includes(k))) return
  const { kind, center, radius, count, width, angle = 0 } = raw as Omit<Focus, "center"> & { center: unknown }
  if (
    Array.isArray(center) &&
    center.length === 2 &&
    [...center, radius, width, angle].every(Number.isFinite) &&
    radius > 0 &&
    width > 0 &&
    Number.isInteger(count) &&
    count >= 1 &&
    count <= limits.svgElements
  )
    return {
      kind,
      center: { x: center[0], y: center[1] },
      radius,
      count,
      width,
      angle,
    }
}

export function readTone(raw: unknown): Tone | undefined {
  if (typeof raw !== "object" || !raw) return
  if (effects.includes((raw as Focus).kind)) return readFocus(raw)
  if (Object.keys(raw).some((k) => !keys.includes(k))) return
  const { kind, pitch, width, endWidth = width, angle = 0 } = raw as Screen
  if (
    kinds.includes(kind) &&
    [pitch, width, endWidth, angle].every(Number.isFinite) &&
    Math.min(width, endWidth) >= 0 &&
    Math.max(width, endWidth) > 0 &&
    Math.max(width, endWidth) < pitch
  )
    return { kind, pitch, width, endWidth, angle }
}

const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

function outline(curve: readonly Segment[], tolerance: number) {
  const edges: Edge[] = []
  let start: Point | undefined
  let prev: Point | undefined
  function flatten(a: Point, b: Point, c: Point, d: Point, depth: number): boolean {
    if (edges.length >= limits.svgElements) return false
    const error = (p: Point, q: Point, r: Point) => Math.hypot(3 * q.x - 2 * p.x - r.x, 3 * q.y - 2 * p.y - r.y) / 3
    if (Math.max(error(a, b, d), error(d, c, a)) <= tolerance) {
      edges.push({ a, b: d, margin: tolerance })
      return true
    }
    if (depth === 0) return false
    const ab = mid(a, b),
      bc = mid(b, c),
      cd = mid(c, d)
    const l = mid(ab, bc),
      r = mid(bc, cd),
      m = mid(l, r)
    return flatten(a, ab, l, m, depth - 1) && flatten(m, r, cd, d, depth - 1)
  }
  for (const s of curve) {
    if (edges.length >= limits.svgElements) return
    if (s.kind === "move") {
      if (start) return
      start = prev = s.to
      continue
    }
    if (!start || !prev) return
    if (s.kind === "close") {
      edges.push({ a: prev, b: start, margin: 0 })
      start = undefined
    } else {
      if (s.kind === "cubic") {
        if (!flatten(prev, s.c1, s.c2, s.to, 16)) return
      } else edges.push({ a: prev, b: s.to, margin: 0 })
      prev = s.to
    }
  }
  if (!start && edges.length) return edges
}

function spans(edges: Edge[], y: number, r: number) {
  const cuts = []
  for (const { a, b, margin } of edges) {
    const [lo, hi] = a.y <= b.y ? [a, b] : [b, a]
    if (hi.y < y - r - margin || lo.y > y + r + margin) continue
    const at = (t: number) => lo.x + (hi.x - lo.x) * ((t - lo.y) / (hi.y - lo.y))
    const x1 = lo.y >= y - r - margin ? lo.x : at(y - r - margin)
    const x2 = hi.y <= y + r + margin ? hi.x : at(y + r + margin)
    const turn = lo.y <= y && hi.y > y ? (lo === a ? 1 : -1) : 0
    cuts.push({ left: Math.min(x1, x2) - margin, right: Math.max(x1, x2) + margin, turn })
  }
  const inside = []
  let winding = 0,
    right = -Infinity
  for (const cut of cuts.sort((a, b) => a.left - b.left)) {
    if (winding && cut.left > right) inside.push({ left: right, right: cut.left })
    right = Math.max(right, cut.right)
    winding += cut.turn
  }
  return inside
}

function polygon(...points: Point[]): Segment[] {
  return [
    { kind: "move", to: points[0]! },
    ...points.slice(1).map((to) => ({ kind: "line" as const, to })),
    { kind: "close" },
  ]
}

function dot({ x, y }: Point, r: number): Segment[] {
  const k = 0.55228475 * r
  const arc = (a: number, b: number, c: number, d: number, u: number, v: number): Segment => ({
    kind: "cubic",
    c1: { x: x + a, y: y + b },
    c2: { x: x + c, y: y + d },
    to: { x: x + u, y: y + v },
  })
  return [
    { kind: "move", to: { x: x + r, y } },
    arc(r, k, k, r, 0, r),
    arc(-k, r, -r, k, -r, 0),
    arc(-r, -k, -k, -r, 0, -r),
    arc(k, -r, r, -k, r, 0),
    { kind: "close" },
  ]
}

function screen(out: Segment[][], outline: Edge[], { kind, angle, pitch, width, endWidth }: Screen) {
  const radians = ((angle % 360) * Math.PI) / 180
  const c = Math.cos(radians),
    s = Math.sin(radians)
  const rotate = ({ x, y }: Point) => ({ x: c * x + s * y, y: c * y - s * x })
  const p = (x: number, y: number) => ({ x: c * x - s * y, y: c * y + s * x })
  const edges = outline.map(({ a, b, margin }) => ({ a: rotate(a), b: rotate(b), margin }))
  const left = Math.min(...edges.map((e) => e.a.x))
  const top = Math.min(...edges.map((e) => e.a.y))
  const height = Math.max(...edges.map((e) => e.a.y)) - top
  const rows = Math.max(1, Math.floor(height / pitch))
  if (!Number.isFinite(left + top + height + rows) || rows > limits.svgElements || rows * edges.length > 2_000_000)
    return false
  let seed = 1
  const noise = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < rows; i++) {
    const y = top + height / 2 + (i - (rows - 1) / 2) * pitch
    const r = (width + (endWidth - width) * (rows === 1 ? 0.5 : i / (rows - 1))) / 2
    if (!r) continue
    const spread = kind === "stipple" ? (pitch - 2 * r) * 0.36 : 0
    for (const { left: from, right: to } of spans(edges, y, r + spread)) {
      if (out.length >= limits.svgElements) return false
      if (kind === "speed") out.push(polygon(p(from, y - r), p(to, y), p(from, y + r)))
      else if (kind === "hatch" || kind === "crosshatch")
        out.push(polygon(p(from, y - r), p(to, y - r), p(to, y + r), p(from, y + r)))
      else {
        const half = kind === "dashes" ? Math.max(r, pitch * 0.36) : r + spread
        const first = Math.ceil((from + half - left) / pitch - 0.5)
        const last = Math.floor((to - half - left) / pitch - 0.5)
        if (
          !Number.isSafeInteger(first) ||
          !Number.isSafeInteger(last) ||
          last - first + 1 > limits.svgElements - out.length
        )
          return false
        for (let j = first; j <= last; j++) {
          const x = left + (j + 0.5) * pitch
          if (kind === "diamonds") out.push(polygon(p(x - r, y), p(x, y - r), p(x + r, y), p(x, y + r)))
          else if (kind === "dashes")
            out.push(polygon(p(x - half, y - r), p(x + half, y - r), p(x + half, y + r), p(x - half, y + r)))
          else if (kind === "stipple")
            out.push(dot(p(x + (2 * noise() - 1) * spread, y + (2 * noise() - 1) * spread), r * (0.5 + noise() * 0.5)))
          else out.push(dot(p(x, y), r))
        }
      }
    }
  }
  return true
}

function clip(points: Point[], distance: (p: Point) => number) {
  const cut: Point[] = []
  let a = points.at(-1)!
  for (const b of points) {
    const u = distance(a),
      v = distance(b)
    if (u < 0 !== v < 0) {
      const t = u / (u - v)
      cut.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
    if (v >= 0) cut.push(b)
    a = b
  }
  return cut
}

function flash(out: Segment[][], outline: Edge[], { center, angle, radius, count, width }: Focus) {
  const rings: Point[][] = []
  for (const { a, b } of outline) {
    if (rings.at(-1)?.at(-1) !== a) rings.push([])
    rings.at(-1)!.push(b)
  }
  let contours = 0
  const step = (2 * Math.PI) / count
  for (let i = 0; i < count; i++) {
    const t = ((angle % 360) * Math.PI) / 180 + i * step
    const c = Math.cos(t),
      s = Math.sin(t)
    const tip = radius * (1 + grain(i) * 0.6)
    const slope = Math.tan(Math.min(step * 0.48, 1.38)) * (1 + tip / (width * (2 + grain(i + 4) * 8)))
    const wedge: Segment[] = []
    for (const ring of rings) {
      let cut = ring
      for (const side of [-1, 1]) {
        cut = clip(cut, ({ x, y }) => {
          const u = x - center.x,
            v = y - center.y
          return (c * u + s * v - tip) * slope + side * (c * v - s * u)
        })
      }
      if (cut.length < 3) continue
      if (++contours > limits.svgElements) return false
      wedge.push(...polygon(...cut))
    }
    if (wedge.length) out.push(wedge)
  }
  return true
}

const grain = (i: number) => ((i + 1) * 0.6180339887) % 1

function axes(outline: Edge[], center: Point, radians: number) {
  const c = Math.cos(radians),
    s = Math.sin(radians)
  const turn = ({ x, y }: Point) => ({
    x: c * (x - center.x) + s * (y - center.y),
    y: c * (y - center.y) - s * (x - center.x),
  })
  const p = (x: number, y: number) => ({ x: center.x + c * x - s * y, y: center.y + c * y + s * x })
  const edges = outline.map(({ a, b, margin }) => ({ a: turn(a), b: turn(b), margin }))
  return { p, edges }
}

function field(out: Segment[][], outline: Edge[], { kind, center, radius, count, width, angle }: Focus) {
  const radians = (((angle % 360) + (kind === "gloom" ? 90 : 0)) * Math.PI) / 180
  const { p, edges } = axes(outline, center, radians)
  const left = Math.min(...edges.map((e) => e.a.x)),
    right = Math.max(...edges.map((e) => e.a.x))
  const top = Math.min(...edges.map((e) => e.a.y)),
    bottom = Math.max(...edges.map((e) => e.a.y))
  for (let i = 0; i < count; i++) {
    const g = grain(i)
    if (kind === "gloom") {
      const y = radius * ((2 * (i + 0.15 + 0.7 * g)) / count - 1)
      const w = (width * (0.16 + 0.84 * grain(i * 7) ** 2)) / 2
      const end = radius * (grain(i * 4) - 0.24) - Math.abs(y) * 0.28
      for (const span of spans(edges, y, w)) {
        const x = Math.min(span.right, end)
        if (x <= span.left) continue
        if (out.length >= limits.svgElements) return false
        out.push(polygon(p(span.left, y - w), p(span.left, y + w), p(x, y)))
      }
    } else {
      const r = (width * (0.23 + 0.77 * grain(i * 11) ** 2)) / 2
      const x = left + r + g * (right - left - 2 * r)
      const y = top + r + ((i + 0.5) / count) * (bottom - top - 2 * r)
      if (
        Math.hypot(x, y) < radius + r ||
        !spans(edges, y, r).some((span) => span.left <= x - r && span.right >= x + r)
      )
        continue
      if (i % 3 !== 0) out.push(dot(p(x, y), r * 0.24))
      else {
        const a = r * 0.14,
          b = r * 0.68
        out.push(
          polygon(
            p(x, y - r),
            p(x + a, y - a),
            p(x + b, y),
            p(x + a, y + a),
            p(x, y + r),
            p(x - a, y + a),
            p(x - b, y),
            p(x - a, y - a),
          ),
        )
      }
    }
  }
  return true
}

function focus(out: Segment[][], outline: Edge[], tone: Focus) {
  const { kind, center, radius, count, width, angle } = tone
  if (count * outline.length > 2_000_000) return false
  if (kind === "flash") return flash(out, outline, tone)
  if (kind === "gloom" || kind === "sparkle") return field(out, outline, tone)
  const reach = Math.max(...outline.map(({ a }) => Math.hypot(a.x - center.x, a.y - center.y)))
  for (let i = 0; i < count; i++) {
    const noise = grain(i)
    const offset = kind === "focus" ? 0 : (noise - 0.5) * 0.62
    const radians = (((angle % 360) + (360 * (i + offset)) / count) * Math.PI) / 180
    const tip = radius * (1 + (kind === "focus" ? 0.4 * grain(i - 1) : 0.25 * grain(i * 4)))
    const w = width * (kind === "focus" ? 1 : 0.28 + 0.72 * grain(i * 7))
    if (tip >= reach) continue
    const half = (x: number) => ((x - tip) / (reach - tip)) * (width / 2)
    const { p, edges } = axes(outline, center, radians)
    for (const { left, right } of spans(edges, 0, w / 2)) {
      const from = Math.max(left, tip)
      if (right <= from) continue
      if (out.length >= limits.svgElements) return false
      if (kind === "burst") {
        const end = from + (right - from) * (0.46 + 0.54 * grain(i * 3))
        const thick = from + (end - from) * (0.09 + noise * 0.22)
        const halfWidth = Math.min(w / 2, (end - from) * 0.085)
        out.push(polygon(p(from, 0), p(thick, -halfWidth), p(end, 0), p(thick, halfWidth)))
        continue
      }
      if (kind === "shock") {
        const len = Math.min(right - from, radius * (0.45 + noise * 0.65))
        const z = (u: number, v: number) => p(from + u * len, v * w)
        out.push(polygon(z(0, 0), z(0.56, -0.5), z(0.52, -0.07), z(1, -0.28), z(0.34, 0.5), z(0.38, 0.06)))
        continue
      }
      const near = half(from)
      out.push(
        near
          ? polygon(p(from, -near), p(right, -half(right)), p(right, half(right)), p(from, near))
          : polygon(p(from, 0), p(right, -half(right)), p(right, half(right))),
      )
    }
  }
  return true
}

export async function toneLayers(curve: readonly Segment[], tone: Tone) {
  const marks: Segment[][] = []
  if ("center" in tone) {
    const drawn = charged(() => {
      const edges = outline(curve, Math.min(0.05, tone.width / 10))
      return edges && focus(marks, edges, tone)
    })
    return drawn ? packPasses([marks]) : undefined
  }
  const first = charged(() => {
    const edges = outline(curve, Math.min(0.05, tone.pitch / 100))
    if (!edges || !screen(marks, edges, tone)) return
    const count = marks.length
    if (tone.kind === "crosshatch" && !screen(marks, edges, { ...tone, angle: tone.angle + 90 })) return
    return count
  })
  if (first === undefined) return
  return packPasses([marks.slice(0, first), marks.slice(first)])
}

export function emptyTone(curve: readonly Segment[], tone: Tone) {
  const edges = "center" in tone ? outline(curve, 0.05) : undefined
  if (!edges?.length || !("center" in tone)) return "No marks fit inside the outline. Reduce pitch or width."
  const { center, radius } = tone
  const reach = Math.round(Math.max(...edges.map(({ a }) => Math.hypot(a.x - center.x, a.y - center.y))))
  return radius * 2 < reach
    ? "No marks fit inside the outline. Reduce radius or width."
    : `No marks fit inside the outline: radius ${String(radius)} reaches past its farthest point, ${String(reach)} px from center. Give a radius under ${String(Math.floor(reach / 2))}.`
}
