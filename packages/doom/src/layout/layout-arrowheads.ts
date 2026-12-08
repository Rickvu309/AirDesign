import { arrowhead, isCardinality } from "./arrowhead.js"
import { strokeRoute, touchesInk } from "./layout-line-crossing.js"
import type { Rect } from "../model/geometry.js"
import { inside } from "./preset-geometry.js"
import type { Point, ResolvedGeometry } from "../model/resolved.js"

export type PlacedArrowhead = {
  readonly box: Rect
  readonly overlaps: (ink: Rect) => boolean
  readonly ring?: { readonly center: Point; readonly radius: number }
}

type Line = Pick<Extract<ResolvedGeometry, { kind: "line" }>, "arrows" | "points">

export const arrowLabelClearance = 2

export function placeArrowheads(
  line: Line,
  weight: number,
  toSlide: (point: Point) => Point,
  onlyCardinalities = false,
): PlacedArrowhead[] {
  return line.arrows.flatMap((kind, end) => {
    if (kind === "none" || (onlyCardinalities && !isCardinality(kind))) return []
    const points = end === 0 ? line.points : line.points.toReversed()
    const [tip] = points
    if (tip === undefined) return []
    const next = points.find((point) => point.x !== tip.x || point.y !== tip.y)
    if (next === undefined) return []
    const length = Math.hypot(tip.x - next.x, tip.y - next.y)
    const cos = (tip.x - next.x) / length
    const sin = (tip.y - next.y) / length
    const head = arrowhead(kind, weight)
    const place = (point: Point) => {
      const x = point.x - head.ref.x
      const y = point.y - head.ref.y
      return toSlide({ x: tip.x + x * cos - y * sin, y: tip.y + x * sin + y * cos })
    }
    if (head.kind === "circle") {
      const center = place(head.center)
      const { radius } = head
      const box = { x: center.x - radius, y: center.y - radius, w: radius * 2, h: radius * 2 }
      return [{ box, overlaps: (ink) => touchesInk(center, center, ink, radius) }]
    }
    if (head.kind === "cardinality") {
      const ring = head.ring === undefined ? undefined : { ...head.ring, center: place(head.ring.center) }
      const radius = head.stroke / 2
      const paths = head.paths.map((path) => strokeRoute(path.map(place), radius, []))
      const bounds = paths.map(({ box }) => box)
      if (ring !== undefined) {
        const reach = ring.radius + radius
        bounds.push({ x: ring.center.x - reach, y: ring.center.y - reach, w: 2 * reach, h: 2 * reach })
      }
      const x = Math.min(...bounds.map((box) => box.x))
      const y = Math.min(...bounds.map((box) => box.y))
      const w = Math.max(...bounds.map((box) => box.x + box.w)) - x
      const h = Math.max(...bounds.map((box) => box.y + box.h)) - y
      return [
        {
          box: { x, y, w, h },
          ...(ring === undefined ? {} : { ring }),
          overlaps: (ink) =>
            paths.some(({ segments }) => segments.some(({ from, to }) => touchesInk(from, to, ink, radius))) ||
            (ring !== undefined && ringOverlaps(ring.center, ring.radius, radius, ink)),
        },
      ]
    }
    const [left, tipPoint, right] = head.points
    const a = place(left)
    const b = place(tipPoint)
    const c = place(right)
    const filled = head.kind === "triangle"
    const ring = filled ? [a, b, c, a] : [a, b, c]
    const { box, radius, segments } = strokeRoute(ring, head.stroke / 2, [])
    return [
      {
        box,
        overlaps: (ink) =>
          segments.some(({ from, to }) => touchesInk(from, to, ink, radius)) ||
          (filled && inside([ring], { x: ink.x, y: ink.y })),
      },
    ]
  })
}

function ringOverlaps(center: Point, radius: number, strokeRadius: number, ink: Rect): boolean {
  const dx = Math.max(ink.x - center.x, center.x - ink.x - ink.w, 0)
  const dy = Math.max(ink.y - center.y, center.y - ink.y - ink.h, 0)
  const farX = Math.max(Math.abs(ink.x - center.x), Math.abs(ink.x + ink.w - center.x))
  const farY = Math.max(Math.abs(ink.y - center.y), Math.abs(ink.y + ink.h - center.y))
  return Math.hypot(dx, dy) <= radius + strokeRadius && Math.hypot(farX, farY) >= radius - strokeRadius
}
