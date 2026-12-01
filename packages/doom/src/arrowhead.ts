import type { Arrow } from "./geometry.js"
import type { Point } from "./resolved.js"

export type Arrowhead = Exclude<Arrow, "none">

type ArrowheadGeometry = {
  readonly length: number
  readonly width: number
  readonly ref: Point
} & (
  | { readonly kind: "circle"; readonly center: Point; readonly radius: number }
  | { readonly kind: "arrow" | "triangle"; readonly points: readonly [Point, Point, Point]; readonly stroke: number }
)

const paths = {
  arrow: { length: 3.2, width: 6.4, stroke: 1 },
  triangle: { length: 3.7, width: 4.3, stroke: 0.6 },
}

export function arrowhead(kind: Arrowhead, weight: number): ArrowheadGeometry {
  if (kind === "circle") {
    const radius = 2 * weight
    const center = { x: radius, y: radius }
    return { kind, length: 2 * radius, width: 2 * radius, ref: center, center, radius }
  }
  const path = paths[kind]
  const length = path.length * weight
  const width = path.width * weight
  const stroke = path.stroke * weight
  const ref = { x: kind === "triangle" ? length + stroke / 2 : length, y: width / 2 }
  const points: readonly [Point, Point, Point] = [
    { x: 0, y: 0 },
    { x: length, y: ref.y },
    { x: 0, y: width },
  ]
  return { kind, length, width, ref, points, stroke }
}
