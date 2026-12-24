import {
  dataPath,
  limits,
  pathLimit,
  pathRibbon,
  pathSegments,
  type Point,
  splinePath,
  taperedPath,
} from "@airdesign/doom"

import { charged, handBackIfDrawn } from "./call-budget.js"

export type Segment = ReturnType<typeof pathSegments>[number]
type Box = { x: number; y: number; w: number; h: number }
type Path = { box: Box; d: string }
type Sample = Point & { width: number | undefined }

function samplesOf(raw: unknown[], mixed: boolean) {
  const samples: Sample[] = []
  const size = Array.isArray(raw[0]) ? raw[0].length : 0
  for (const row of raw) {
    if (
      !Array.isArray(row) ||
      (!mixed && row.length !== size) ||
      (row.length !== 2 && row.length !== 3) ||
      !row.every(Number.isFinite)
    )
      return []
    const [x, y, width] = row
    if (width < 0) return []
    const last = samples.at(-1)
    if (last && last.x === x && last.y === y) samples.pop()
    samples.push({ x, y, width })
  }
  return samples
}

function centerLine(samples: Sample[]): Segment[] {
  return [{ kind: "move", to: samples[0]! }, ...splinePath(samples)]
}

function weighted(p: Sample): p is Point & { width: number } {
  return p.width !== undefined
}

function ink(raw: unknown[]): Segment[] {
  const samples = samplesOf(raw, false)
  if (samples.length < 2) return []
  if (!samples.every(weighted)) return centerLine(samples)
  if (samples.every((p) => p.width === 0)) return []
  return taperedPath(samples)
}

export function segmentsOf(d: unknown, points: unknown): readonly Segment[] {
  if (points === undefined && typeof d === "string") return pathSegments(d, true)
  if (d === undefined && Array.isArray(points)) return ink(points)
  return []
}

export function dataSegments(data: unknown, base: unknown): readonly Segment[] {
  if (!Array.isArray(data) || (base !== undefined && !Number.isFinite(base))) return []
  const points = samplesOf(data, false)
  const rising = points.every((point, at) => at === 0 || point.x > points[at - 1]!.x)
  if (points.length < 2 || points.length !== data.length || !rising || points.some(weighted)) return []
  const curve = dataPath(points)
  if (typeof base !== "number") return curve
  const [first, last] = [points[0]!, points.at(-1)!]
  return [
    ...curve,
    { kind: "line", to: { x: last.x, y: base } },
    { kind: "line", to: { x: first.x, y: base } },
    { kind: "close" },
  ]
}

function extrema(p: number, q: number, r: number, s: number) {
  const a = -p + 3 * q - 3 * r + s
  const b = 2 * (p - 2 * q + r)
  const c = q - p
  const det = b * b - 4 * a * c
  const roots =
    Math.abs(a) < 1e-12
      ? b === 0
        ? []
        : [-c / b]
      : det < 0
        ? []
        : [(-b + Math.sqrt(det)) / (2 * a), (-b - Math.sqrt(det)) / (2 * a)]
  return roots
    .filter((t) => t > 0 && t < 1)
    .map((t) => {
      const u = 1 - t
      return u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s
    })
}

function bounds(segments: readonly Segment[]): Box | undefined {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity
  let start = { x: 0, y: 0 }
  let prev = start
  for (const s of segments) {
    if (s.kind === "close") {
      prev = start
      continue
    }
    if (s.kind === "move") start = s.to
    else {
      const xs = s.kind === "cubic" ? extrema(prev.x, s.c1.x, s.c2.x, s.to.x) : []
      const ys = s.kind === "cubic" ? extrema(prev.y, s.c1.y, s.c2.y, s.to.y) : []
      x = Math.min(x, prev.x, s.to.x, ...xs)
      right = Math.max(right, prev.x, s.to.x, ...xs)
      y = Math.min(y, prev.y, s.to.y, ...ys)
      bottom = Math.max(bottom, prev.y, s.to.y, ...ys)
    }
    prev = s.to
  }
  const w = right - x,
    h = bottom - y
  return Number.isFinite(w + h) && (w > 0 || h > 0) ? { x, y, w, h } : undefined
}

function normalized(segments: readonly Segment[]): Path | undefined {
  const box = bounds(segments)
  if (!box) return
  const number = (v: number) => String(Math.round(v * 100000) / 100000).replace(/^(-?)0\./, "$1.")
  const p = (pt: Point) => number(box.w ? (pt.x - box.x) / box.w : 0) + " " + number(box.h ? (pt.y - box.y) / box.h : 0)
  const d = segments
    .map((s) => {
      if (s.kind === "close") return "Z"
      if (s.kind === "cubic") return "C" + p(s.c1) + " " + p(s.c2) + " " + p(s.to)
      return (s.kind === "move" ? "M" : "L") + p(s.to)
    })
    .join("")
  return { box, d }
}

function outlines(segments: readonly Segment[]): Segment[][] {
  const parts: Segment[][] = []
  for (const s of segments) {
    if (s.kind === "move" || !parts.length) parts.push([])
    parts.at(-1)!.push(s)
  }
  return parts
}

function shapes(segments: readonly Segment[]): Segment[][] {
  const parts = outlines(segments)
  const boxes = parts.map(bounds)
  const root = parts.map((_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)))
  const order = parts.map((_, i) => i).sort((a, b) => (boxes[a]?.x ?? 0) - (boxes[b]?.x ?? 0))
  let open: number[] = []
  for (const i of order) {
    const a = boxes[i]
    if (!a) continue
    open = open.filter((j) => boxes[j]!.x + boxes[j]!.w >= a.x)
    for (const j of open) {
      const b = boxes[j]!
      if (b.y <= a.y + a.h && a.y <= b.y + b.h) root[find(i)] = find(j)
    }
    open.push(i)
  }
  const groups = new Map<number, Segment[]>()
  parts.forEach((part, i) => {
    const key = find(i)
    groups.set(key, [...(groups.get(key) ?? []), ...part])
  })
  return [...groups.values()]
}

export function pieces(segments: readonly Segment[], split: boolean, apart: boolean): Path[] {
  const path = normalized(segments)
  if (!path) return []
  if (path.d.length <= pathLimit) return [path]
  const separate = apart && segments.slice(1).some((s) => s.kind === "move") ? shapes(segments) : []
  if (separate.length > 1) return separate.some((shape) => !bounds(shape)) ? [] : packMarks(separate)
  if (!split || segments.length < 3 || segments.slice(1).some((s) => s.kind === "move" || s.kind === "close")) return []
  const middle = Math.floor(segments.length / 2)
  const end = segments[middle]!
  if (end.kind === "close") return []
  const a = pieces(segments.slice(0, middle + 1), true, apart)
  const b = pieces([{ kind: "move", to: end.to }, ...segments.slice(middle + 1)], true, apart)
  return a.length && b.length ? [...a, ...b] : []
}

export function markLayers(marks: readonly string[]): Path[] {
  const curves = marks.map((mark) => pathSegments(mark, true))
  if (!curves.length || curves.some((curve) => !bounds(curve))) return []
  return packMarks(curves)
}

function packMarks(curves: readonly (readonly Segment[])[]): Path[] {
  function pack(start: number, end: number): Path[] {
    const part = normalized(curves.slice(start, end).flat())
    if (!part) return []
    if (part.d.length <= pathLimit) return [part]
    if (end - start === 1) return []
    const middle = Math.floor((start + end) / 2)
    const left = pack(start, middle)
    const right = pack(middle, end)
    return left.length && right.length ? [...left, ...right] : []
  }
  return pack(0, curves.length)
}

type Guide = ([number, number] | [number, number, number])[]

function pressure(mark: unknown, automatic: boolean): mark is Guide {
  return (
    Array.isArray(mark) &&
    mark.length >= 2 &&
    mark.every(
      (p) =>
        Array.isArray(p) &&
        p.every(Number.isFinite) &&
        ((automatic && p.length === 2) || (p.length === 3 && p[2] >= 0)),
    )
  )
}

function blend(a: Guide, b: Guide, t: number): Guide {
  return a.map(([x, y, w], i) => {
    const [u, v, r] = b[i]!
    if (w === undefined || r === undefined) return [x * (1 - t) + u * t, y * (1 - t) + v * t]
    return [x * (1 - t) + u * t, y * (1 - t) + v * t, w * (1 - t) + r * t]
  })
}

function apart(a: readonly number[], b: readonly number[]) {
  return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)
}

function facing(a: Guide, b: Guide): Guide {
  const same = apart(a[0]!, b[0]!) + apart(a.at(-1)!, b.at(-1)!)
  const crossed = apart(a[0]!, b.at(-1)!) + apart(a.at(-1)!, b[0]!)
  return crossed < same ? b.toReversed() : b
}

function stations(guide: Guide) {
  const run = [0]
  for (let i = 1; i < guide.length; i++) run.push(run[i - 1]! + apart(guide[i - 1]!, guide[i]!))
  const total = run.at(-1)!
  return run.map((d, i) => (total > 0 ? d / total : i / (guide.length - 1)))
}

function resample(guide: Guide, at: readonly number[], to: readonly number[]): Guide {
  let i = 0
  return to.map((f) => {
    while (i < at.length - 2 && at[i + 1]! < f) i++
    const span = at[i + 1]! - at[i]!
    const t = span > 0 ? Math.min(Math.max((f - at[i]!) / span, 0), 1) : 0
    const [x, y, w] = guide[i]!
    const [u, v, r] = guide[i + 1]!
    if (w === undefined || r === undefined) return [x + (u - x) * t, y + (v - y) * t]
    return [x + (u - x) * t, y + (v - y) * t, w + (r - w) * t]
  })
}

function matched(a: Guide, b: Guide): [Guide, Guide] {
  const ta = stations(a)
  const tb = stations(b)
  const merged: number[] = []
  let i = 0,
    j = 0
  while (i < ta.length || j < tb.length) {
    const f = j >= tb.length || (i < ta.length && ta[i]! <= tb[j]!) ? ta[i++]! : tb[j++]!
    if (!merged.length || f - merged.at(-1)! > 1e-9) merged.push(f)
  }
  return [resample(a, ta, merged), resample(b, tb, merged)]
}

function pair(a: Guide, b: Guide): [Guide, Guide] {
  const c = facing(a, b)
  return c === b && a.length === b.length ? [a, b] : matched(a, c)
}

function guides(marks: unknown[], between: unknown, automatic = false) {
  if (typeof between !== "number" || !Number.isSafeInteger(between) || between < 0 || (between > 0 && marks.length < 2))
    return
  let count = 0
  const curves: Guide[] = []
  let prev: Guide | undefined
  for (const mark of marks) {
    if (!Array.isArray(mark)) return
    count += mark.length
    if (count > limits.svgElements || !pressure(mark, automatic)) return
    if (prev && between) {
      const [a, b] = pair(prev, mark)
      count += a.length * between
      if (count > limits.svgElements) return
      for (let j = 1; j <= between; j++) curves.push(blend(a, b, j / (between + 1)))
    }
    curves.push(mark)
    prev = mark
  }
  return curves
}

export async function brushLayers(marks: unknown[], between: unknown = 0) {
  const curves = charged(() => {
    const strokes = guides(marks, between)?.map((mark) => ink(mark))
    if (strokes?.every((c) => c.length && bounds(c))) return strokes
  })
  return curves && packPasses([curves])
}

export async function packPasses(passes: Segment[][][]) {
  const layers: Path[] = []
  for (const pass of passes) {
    for (let i = 0; i < pass.length; i += 128) {
      await handBackIfDrawn()
      const parts = charged(() => packMarks(pass.slice(i, i + 128)))
      if (!parts.length) return
      layers.push(...parts)
    }
  }
  return layers
}

export async function penLayers(
  d: unknown,
  points: unknown,
  marks: unknown[] | undefined,
  between: unknown,
  profile: Parameters<typeof pathRibbon>[1],
  width: number,
  seed: number,
) {
  if (
    (points !== undefined && (!Array.isArray(points) || d !== undefined)) ||
    (d !== undefined && typeof d !== "string")
  )
    return
  const input = !marks
    ? [points ?? d]
    : Array.isArray(marks[0])
      ? charged(() => guides(marks, between === undefined ? 0 : between, true))
      : marks
  if (!input) return
  const curves: Segment[][] = []
  let count = 0
  for (const [i, mark] of input.entries()) {
    if (i % 64 === 0) await handBackIfDrawn()
    const parts = charged(() => {
      if (typeof mark === "string") return pathRibbon(pathSegments(mark, true), profile, width, seed + i)
      if (!Array.isArray(mark)) return []
      const samples = samplesOf(mark, true)
      if (samples.length < 2 || samples.every((p) => p.width === 0)) return []
      if (!profile.bands.length && samples.every(weighted)) return [taperedPath(samples)]
      return pathRibbon(
        centerLine(samples),
        profile,
        width,
        seed + i,
        samples.map((p) => p.width),
      )
    })
    if (!parts.length) return
    for (const part of parts) {
      count += part.length
      if (count > limits.svgElements * 10 || !part.length || !bounds(part)) return
      curves.push(part)
    }
  }
  return packPasses([curves])
}
