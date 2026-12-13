import type { Point } from "../model/index.js"
import type { PathSegment } from "./path-segments.js"

type TaperSample = Point & { readonly width: number }

function tangent(points: readonly Point[], i: number) {
  const a = points[Math.max(i - 1, 0)]!
  const b = points[Math.min(i + 1, points.length - 1)]!
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
}

export function splinePath(points: readonly Point[]): PathSegment[] {
  return points.slice(1).map((to, i) => {
    const a = points[i]!
    const span = Math.hypot(to.x - a.x, to.y - a.y) / 3
    const from = tangent(points, i)
    const end = tangent(points, i + 1)
    return {
      kind: "cubic",
      c1: { x: a.x + span * from.x, y: a.y + span * from.y },
      c2: { x: to.x - span * end.x, y: to.y - span * end.y },
      to,
    }
  })
}

export function taperedPath(samples: readonly TaperSample[]): PathSegment[] {
  const edge = (side: number) =>
    samples.map((p, i) => {
      const t = tangent(samples, i)
      return { x: p.x - (side * t.y * p.width) / 2, y: p.y + (side * t.x * p.width) / 2 }
    })
  const left = edge(1)
  const right = edge(-1).reverse()
  return [
    { kind: "move", to: left[0]! },
    ...splinePath(left),
    { kind: "line", to: right[0]! },
    ...splinePath(right),
    { kind: "close" },
  ]
}
