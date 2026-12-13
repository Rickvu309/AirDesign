import type { Point, Props } from "../model/index.js"
import type { PathSegment } from "./path-segments.js"

type Drawn = Exclude<PathSegment, { kind: "close" }>

const along = (at: Point, unit: Point, by: number): Point => ({ x: at.x + unit.x * by, y: at.y + unit.y * by })

function unitOf(from: Point, to: Point): { readonly unit: Point; readonly length: number } {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  return { unit: length === 0 ? { x: 0, y: 0 } : { x: (to.x - from.x) / length, y: (to.y - from.y) / length }, length }
}

function bend(before: Point, corner: Point, after: Point, radius: number) {
  const into = unitOf(before, corner)
  const out = unitOf(corner, after)
  const turn = Math.acos(Math.max(-1, Math.min(1, into.unit.x * out.unit.x + into.unit.y * out.unit.y)))
  if (into.length === 0 || out.length === 0 || turn < 1e-6 || Math.PI - turn < 1e-6) return null
  const half = Math.tan(turn / 2)
  const reach = Math.min(radius * half, into.length / 2, out.length / 2)
  const pull = (4 / 3) * Math.tan(turn / 4) * (reach / half)
  const enter = along(corner, into.unit, -reach)
  const leave = along(corner, out.unit, reach)
  return { enter, c1: along(enter, into.unit, pull), c2: along(leave, out.unit, -pull), leave }
}

export const bendRadius = (radius: Props["radius"] | undefined): number =>
  typeof radius === "number" ? radius : (radius?.[0] ?? 0)

export function routeSegments(points: readonly Point[], curved: boolean, radius = 0): readonly Drawn[] {
  const [first, ...rest] = points
  if (first === undefined) return []
  const start: Drawn = { kind: "move", to: first }
  if (curved && rest.length === 3) return [start, { kind: "cubic", c1: rest[0]!, c2: rest[1]!, to: rest[2]! }]
  const out: Drawn[] = [start]
  points.slice(1).forEach((point, at) => {
    const corner =
      radius > 0 && !curved && at + 2 < points.length ? bend(points[at]!, point, points[at + 2]!, radius) : null
    const to = corner?.enter ?? point
    const pen = out.at(-1)!.to
    if (out.at(-1)!.kind !== "cubic" || pen.x !== to.x || pen.y !== to.y) out.push({ kind: "line", to })
    if (corner !== null) out.push({ kind: "cubic", c1: corner.c1, c2: corner.c2, to: corner.leave })
  })
  return out
}

function cubicAt(from: Point, pullFrom: Point, pullTo: Point, to: Point, share: number): Point {
  const rest = 1 - share
  const a = rest * rest * rest
  const b = 3 * rest * rest * share
  const c = 3 * rest * share * share
  const d = share * share * share
  return {
    x: a * from.x + b * pullFrom.x + c * pullTo.x + d * to.x,
    y: a * from.y + b * pullFrom.y + c * pullTo.y + d * to.y,
  }
}

export function segmentSpots(segments: readonly Drawn[]): readonly Point[] {
  return segments.flatMap((segment, at) => {
    if (segment.kind !== "cubic") return [segment.to]
    const from = segments[at - 1]!.to
    return Array.from({ length: 16 }, (_, step) => cubicAt(from, segment.c1, segment.c2, segment.to, (step + 1) / 16))
  })
}
