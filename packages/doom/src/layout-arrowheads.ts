import { arrowhead } from "./arrowhead.js"
import { strokeRoute, touchesInk } from "./layout-line-crossing.js"
import type { Rect } from "./layout-problems.js"
import { inside } from "./preset-geometry.js"
import type { Point, ResolvedGeometry } from "./resolved.js"

export type PlacedArrowhead = {
  readonly box: Rect
  readonly overlaps: (ink: Rect) => boolean
}

type Line = Pick<Extract<ResolvedGeometry, { kind: "line" }>, "arrows" | "points">

export const arrowLabelClearance = 2

export function placeArrowheads(line: Line, weight: number, toSlide: (point: Point) => Point): PlacedArrowhead[] {
  return line.arrows.flatMap((kind, end) => {
    if (kind === "none") return []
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
