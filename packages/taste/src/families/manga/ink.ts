import { type PathSegment, pathSegments, splinePath } from "@airdesign/doom"
import { mangaFacts as f } from "./facts.js"
import type { Flat } from "./view.js"

export type Paint = "ink" | "paper" | "tone" | "shade"
export type Stroke = {
  readonly name: string
  readonly d: string
  readonly fill?: Paint
  readonly stroke?: Paint
  readonly width?: number
  readonly color?: string
  readonly opacity?: number
  readonly blur?: number
}
export type Place = {
  readonly scale: number
  readonly angle?: number
  readonly flip?: boolean
  readonly at: Flat
  readonly line?: number
}

const number = (value: number) => String(Math.round(value * f.thousandths) / f.thousandths)
const rounded = (value: number) => Math.round(value * f.hundredths) / f.hundredths
const pair = ({ x, y }: { readonly x: number; readonly y: number }) => `${number(x)} ${number(y)}`

function pathOf(segments: readonly PathSegment[]): string {
  return segments
    .map((s) => {
      if (s.kind === "close") return "Z"
      if (s.kind === "cubic") return `C${pair(s.c1)} ${pair(s.c2)} ${pair(s.to)}`
      return `${s.kind === "move" ? "M" : "L"}${pair(s.to)}`
    })
    .join("")
}

const point = ([x, y]: Flat) => ({ x, y })

export function curve(points: readonly Flat[]): string {
  if (points.length < 2) return ""
  return pathOf([{ kind: "move", to: point(points[0]!) }, ...splinePath(points.map(point))])
}

const lead = (from: Flat, to: Flat, back: Flat, share: number) =>
  point([from[0] + (to[0] - back[0]) * share, from[1] + (to[1] - back[1]) * share])

export function polygon(points: readonly Flat[]): string {
  if (points.length < f.third) return ""
  return pathOf([
    { kind: "move", to: point(points[0]!) },
    ...points.slice(1).map((at) => ({ kind: "line" as const, to: point(at) })),
    { kind: "close" },
  ])
}

export function loop(points: readonly Flat[]): string {
  const count = points.length
  if (count < f.third) return ""
  const at = (i: number) => points[(i + count) % count]!
  const segments: PathSegment[] = [{ kind: "move", to: point(at(0)) }]
  for (let i = 0; i < count; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    segments.push({ kind: "cubic", c1: lead(b, c, a, f.tangent), c2: lead(c, b, e, f.tangent), to: point(c) })
  }
  segments.push({ kind: "close" })
  return pathOf(segments)
}

export function hull(points: readonly Flat[]): readonly Flat[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length < f.third) return sorted
  const cross = (o: Flat, a: Flat, b: Flat) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: readonly Flat[]) => {
    const out: Flat[] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(sorted), ...half(sorted.toReversed())]
}

export function evened(points: readonly Flat[]): readonly Flat[] {
  const count = points.length
  if (count < f.third) return points
  const spans = points.map((p, i) => {
    const q = points[(i + 1) % count]!
    return Math.hypot(q[0] - p[0], q[1] - p[1])
  })
  const total = spans.reduce((sum, span) => sum + span, 0)
  if (total === 0) return points
  const step = total / f.outlinePoints
  const out: Flat[] = []
  let edge = 0
  let walked = 0
  for (let k = 0; k < f.outlinePoints; k++) {
    const goal = k * step
    while (walked + spans[edge]! < goal && edge < count - 1) walked += spans[edge++]!
    const share = spans[edge]! === 0 ? 0 : (goal - walked) / spans[edge]!
    const [p, q] = [points[edge]!, points[(edge + 1) % count]!]
    out.push([p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share])
  }
  return out
}

export function placed({ scale, angle = 0, flip = false, at }: Place): (p: Flat) => Flat {
  const [c, s] = [Math.cos((angle * Math.PI) / f.halfTurn), Math.sin((angle * Math.PI) / f.halfTurn)]
  return ([x0, y]) => {
    const x = flip ? -x0 : x0
    return [at[0] + (x * c - y * s) * scale, at[1] + (x * s + y * c) * scale]
  }
}

export function mapped(d: string, at: (x: number, y: number) => Flat): string {
  const to = (p: { readonly x: number; readonly y: number }) => {
    const [x, y] = at(p.x, p.y)
    return { x, y }
  }
  return pathOf(
    pathSegments(d).map((s): PathSegment => {
      if (s.kind === "close") return s
      if (s.kind === "cubic") return { kind: "cubic", c1: to(s.c1), c2: to(s.c2), to: to(s.to) }
      return { kind: s.kind, to: to(s.to) }
    }),
  )
}

export function moved(stroke: Stroke, place: Place): Stroke {
  const move = placed(place)
  return {
    ...stroke,
    d: mapped(stroke.d, (x, y) => move([x, y])),
    ...(stroke.width === undefined ? {} : { width: rounded(stroke.width * (place.line ?? place.scale)) }),
  }
}

export const inkLine = (name: string, d: string, line: number): Stroke => ({ name, d, stroke: "ink", width: line })

export const isShape = (stroke: Stroke) => stroke.fill !== undefined && stroke.stroke === "ink"

export type Piece = {
  readonly depth: number
  readonly strokes: readonly Stroke[]
  readonly group?: string
  readonly bare?: boolean
}
type Weights = { readonly contour: number; readonly interior: number }

export function inked(pieces: readonly Piece[], { contour, interior }: Weights): readonly Stroke[] {
  const order = pieces.toSorted((a, b) => a.depth - b.depth)
  const contourOf = ({ strokes, bare }: Piece) =>
    (bare === true ? [] : strokes)
      .filter(isShape)
      .map((s): Stroke => ({ name: "Contour", d: s.d, fill: "ink", stroke: "ink", width: contour * 2 }))
  const outline = order.filter(({ group }) => group === undefined).flatMap(contourOf)
  const inside = order.flatMap((piece, i) => {
    const lead = piece.group !== undefined && order[i - 1]?.group !== piece.group
    const end = order.findIndex((each, j) => j > i && each.group !== piece.group)
    const run = lead ? order.slice(i, end < 0 ? undefined : end) : []
    return [
      ...run.flatMap(contourOf),
      ...piece.strokes.map((s): Stroke => (s.stroke === undefined ? s : { ...s, width: s.width ?? interior })),
    ]
  })
  return [...outline, ...inside]
}
