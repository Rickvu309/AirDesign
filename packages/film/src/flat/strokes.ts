import {
  arrowhead,
  isCardinality,
  type Outline,
  ownsArt,
  pathSegments,
  placeArrowheads,
  type Resolved,
  type ResolvedPaint,
  strokeDash,
} from "@airdesign/doom"
import type { Brush, Tools } from "./brush.js"
import { borderAlong } from "./borders.js"
import { gradientOver } from "./fills.js"
import { around } from "./geometry.js"
import type { Hairline, Stir } from "./hairlines.js"

type Line = Extract<NonNullable<Resolved["geometry"]>, { kind: "line" }>
type Point = { readonly x: number; readonly y: number }

type Thin = (weight: number, way?: keyof Stir) => Hairline

const bends = 16
const thinnest = 0.01

function cubicAt(from: Point, c1: Point, c2: Point, to: Point, t: number): Point {
  const u = 1 - t
  const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return { x: a * from.x + b * c1.x + c * c2.x + d * to.x, y: a * from.y + b * c1.y + c * c2.y + d * to.y }
}

function tracesOf(d: string): Point[][] {
  const traces: Point[][] = []
  for (const segment of pathSegments(d)) {
    const trace = traces.at(-1)
    const last = trace?.at(-1)
    if (segment.kind === "move") traces.push([segment.to])
    else if (trace === undefined || last === undefined) continue
    else if (segment.kind === "close") trace.push(trace[0]!)
    else if (segment.kind !== "cubic") trace.push(segment.to)
    else for (let at = 1; at <= bends; at++) trace.push(cubicAt(last, segment.c1, segment.c2, segment.to, at / bends))
  }
  return traces
}

const lengthOf = (points: readonly Point[]) =>
  points.reduce(
    (sum, { x, y }, at) => sum + (at === 0 ? 0 : Math.hypot(x - points[at - 1]!.x, y - points[at - 1]!.y)),
    0,
  )

export function drawnPart(d: string, share: number): string {
  if (share >= 1) return d
  const traces = tracesOf(d)
  let left = traces.reduce((sum, trace) => sum + lengthOf(trace), 0) * Math.max(0, share)
  let drawn = ""
  for (const trace of traces) {
    if (left <= 0) break
    drawn += `M${String(trace[0]!.x)} ${String(trace[0]!.y)}`
    for (const [at, to] of trace.entries()) {
      if (at === 0 || left <= 0) continue
      const from = trace[at - 1]!
      const long = Math.hypot(to.x - from.x, to.y - from.y)
      const part = long === 0 ? 1 : Math.min(1, left / long)
      drawn += `L${String(from.x + (to.x - from.x) * part)} ${String(from.y + (to.y - from.y) * part)}`
      left -= long
    }
  }
  return drawn
}

function along(points: readonly Point[], share: number): Point[] {
  let left = lengthOf(points) * share
  const kept = [points[0]!]
  for (const [at, to] of points.entries()) {
    if (at === 0) continue
    const from = points[at - 1]!
    const long = Math.hypot(to.x - from.x, to.y - from.y)
    if (long >= left) {
      const part = long === 0 ? 1 : left / long
      return [...kept, { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }]
    }
    kept.push(to)
    left -= long
  }
  return kept
}

function paintHeads(brush: Brush, line: Line, weight: number, color: string, share: number) {
  const reached = share >= 1 ? line.points : along(line.points, share)
  line.arrows.forEach((kind, end) => {
    if (kind === "none") return
    const points = end === 0 ? line.points : reached.toReversed()
    const [tip] = points
    const next = points.find((point) => tip !== undefined && (point.x !== tip.x || point.y !== tip.y))
    if (tip === undefined || next === undefined) return
    const long = Math.hypot(tip.x - next.x, tip.y - next.y)
    const [cos, sin] = [(tip.x - next.x) / long, (tip.y - next.y) / long]
    const head = arrowhead(kind, weight)
    const { x: rx, y: ry } = head.ref
    brush.save()
    brush.transform(cos, sin, -sin, cos, tip.x - (rx * cos - ry * sin), tip.y - (rx * sin + ry * cos))
    brush.fillStyle = color
    brush.strokeStyle = color
    brush.setLineDash([])
    brush.beginPath()
    const lines = (drawn: readonly Point[]) =>
      drawn.forEach(({ x, y }, at) => (at === 0 ? brush.moveTo(x, y) : brush.lineTo(x, y)))
    if (head.kind === "circle") {
      brush.arc(head.center.x, head.center.y, head.radius, 0, 2 * Math.PI)
      brush.fill()
      brush.restore()
      return
    }
    brush.lineWidth = head.stroke
    brush.lineCap = "round"
    brush.lineJoin = "round"
    if (head.kind === "cardinality") {
      head.paths.forEach(lines)
      if (head.ring !== undefined) {
        const { center, radius } = head.ring
        brush.moveTo(center.x + radius, center.y)
        brush.arc(center.x, center.y, radius, 0, 2 * Math.PI)
      }
    } else {
      lines(head.points)
      if (head.kind === "triangle") {
        brush.closePath()
        brush.fill()
      }
    }
    brush.stroke()
    brush.restore()
  })
}

function holesOf({ geometry, box }: Resolved, weight: number): string | null {
  if (geometry?.kind !== "line") return null
  const plate = geometry.label
  const rings = geometry.arrows.some(isCardinality)
    ? placeArrowheads(geometry, weight, (point) => point, true).flatMap(({ ring }) =>
        ring === undefined ? [] : [ring],
      )
    : []
  if (plate === undefined && rings.length === 0) return null
  const reach = weight * 4
  const [left, top] = [Math.min(0, plate?.x ?? 0) - reach, Math.min(0, plate?.y ?? 0) - reach]
  const right = Math.max(box.w, plate === undefined ? 0 : plate.x + plate.w) + reach
  const bottom = Math.max(box.h, plate === undefined ? 0 : plate.y + plate.h) + reach
  const rect = (x: number, y: number, w: number, h: number) =>
    `M${String(x)} ${String(y)}h${String(w)}v${String(h)}h${String(-w)}Z`
  return [
    rect(left, top, right - left, bottom - top),
    ...(plate === undefined ? [] : [rect(plate.x, plate.y, plate.w, plate.h)]),
    ...rings.map(({ center: { x, y }, radius: r }) => {
      const arc = `a${String(r)} ${String(r)} 0 1 0`
      return `M${String(x - r)} ${String(y)}${arc} ${String(2 * r)} 0${arc} ${String(-2 * r)} 0Z`
    }),
  ].join("")
}

function boundsOf(d: string) {
  return around(tracesOf(d).flat())
}

export function paintStrokes(
  brush: Brush,
  { path }: Tools,
  node: Resolved,
  outline: Outline,
  share: number,
  thin: Thin,
) {
  const { stroke, strokes, geometry, box } = node
  const [first] = strokes
  if (stroke === null || first === undefined || ownsArt(geometry) || share <= 0) return
  const { w, h } = box
  const { sides } = stroke
  if (sides !== undefined && first.kind === "solid") {
    brush.save()
    const through = brush.globalAlpha * first.opacity
    brush.fillStyle = first.color
    const [t, b] = [sides.t, sides.b].map((side) => thin(side ?? 0, "down"))
    const [l, r] = [sides.l, sides.r].map((side) => thin(side ?? 0, "across"))
    const edge = ({ width, strength }: Hairline, area: (deep: number) => readonly [number, number, number, number]) => {
      if (width === 0) return
      brush.globalAlpha = through * strength
      brush.fillRect(...area(width))
    }
    const faint = [t!, b!, l!, r!].some(({ strength }) => strength < 1)
    const [top, tall] = faint ? [t!.width, h - t!.width - b!.width] : [0, h]
    edge(t!, (deep) => [0, 0, w, deep])
    edge(b!, (deep) => [0, h - deep, w, deep])
    edge(l!, (deep) => [0, top, deep, tall])
    edge(r!, (deep) => [w - deep, top, deep, tall])
    brush.restore()
    return
  }
  const open = geometry?.kind === "line" || geometry?.kind === "path"
  const align = open ? "center" : stroke.align
  const headed = geometry?.kind === "line" && geometry.arrows.includes("triangle")
  const round = open || stroke.dash === "dot"
  const holes = holesOf(node, stroke.weight)
  const shape = outline.fill ?? outline.stroke[0] ?? ""
  const flat = geometry?.kind === "line" ? thinnest : 0
  const lies = h <= w * flat ? "down" : w <= h * flat ? "across" : undefined
  const headless = geometry?.kind !== "line" || geometry.arrows.every((kind) => kind === "none")
  const whole = stroke.dash === "solid" || !round
  const { width, strength } = headless && whole ? thin(stroke.weight, lies) : { width: stroke.weight, strength: 1 }
  const along = share < 1 || holes !== null ? null : borderAlong(node, shape, width)
  brush.save()
  if (along !== null) brush.translate(along.inset, along.inset)
  else if (holes !== null) brush.clip(path(holes), "evenodd")
  else if (align === "inside") brush.clip(path(shape))
  else if (align === "outside") {
    const reach = width * 2
    const [wide, tall] = [w + 2 * reach, h + 2 * reach]
    brush.clip(
      path(`M${String(-reach)} ${String(-reach)}h${String(wide)}v${String(tall)}h${String(-wide)}Z${shape}`),
      "evenodd",
    )
  }
  brush.globalAlpha *= strength
  brush.lineWidth = align === "center" || along !== null ? width : width * 2
  brush.lineCap = round && !(headed && stroke.dash !== "dot") ? "round" : "butt"
  brush.lineJoin = round ? "round" : "miter"
  brush.miterLimit = 4
  brush.setLineDash([...strokeDash(stroke)])
  const inked = (paint: ResolvedPaint, d: string) =>
    paint.kind === "solid" ? paint.color : paint.kind === "gradient" ? gradientOver(brush, paint, boundsOf(d)) : null
  for (const paint of strokes)
    for (const d of along === null ? outline.stroke : [along.d]) {
      const ink = inked(paint, d)
      if (ink === null) continue
      brush.save()
      brush.globalAlpha *= paint.opacity
      brush.strokeStyle = ink
      brush.stroke(path(drawnPart(d, share)))
      brush.restore()
    }
  brush.restore()
  if (geometry?.kind === "line" && first.kind === "solid") {
    brush.save()
    brush.globalAlpha *= first.opacity
    paintHeads(brush, geometry, stroke.weight, first.color, share)
    brush.restore()
  }
}
