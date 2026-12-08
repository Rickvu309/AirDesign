import { cardinalities, type Arrow } from "../model/geometry.js"
import type { Point } from "../model/resolved.js"

export type Arrowhead = Exclude<Arrow, "none">
type Cardinality = (typeof cardinalities)[number]

type Ring = { readonly center: Point; readonly radius: number }

export function isCardinality(kind: Arrow): kind is Cardinality {
  return cardinalities.some((value) => kind === value)
}

type ArrowheadGeometry = {
  readonly length: number
  readonly width: number
  readonly ref: Point
} & (
  | ({ readonly kind: "circle" } & Ring)
  | { readonly kind: "arrow" | "triangle"; readonly points: readonly [Point, Point, Point]; readonly stroke: number }
  | {
      readonly kind: "cardinality"
      readonly paths: readonly (readonly Point[])[]
      readonly stroke: number
      readonly ring?: Ring
    }
)

const paths = {
  arrow: { length: 3.2, width: 6.4, stroke: 1 },
  triangle: { length: 3.7, width: 4.3, stroke: 0.6 },
}

const circleRadius = (weight: number) => 2 * weight

export function arrowhead(kind: Arrowhead, weight: number): ArrowheadGeometry {
  if (kind === "circle") {
    const radius = circleRadius(weight)
    const center = { x: radius, y: radius }
    return { kind, length: 2 * radius, width: 2 * radius, ref: center, center, radius }
  }
  if (isCardinality(kind)) return cardinality(kind, weight)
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

function cardinality(kind: Cardinality, weight: number): ArrowheadGeometry {
  const { arrow } = paths
  const stroke = arrow.stroke * weight
  const width = arrow.width * weight
  const radius = circleRadius(weight)
  const center = width / 2
  const outer = 2 * (radius + stroke)
  const many = kind === "zero-or-many" || kind === "one-or-many"
  const optional = kind === "zero-or-many" || kind === "zero-or-one"
  const length = many ? outer + arrow.length * weight : outer
  const bar = (x: number) => [
    { x, y: 0 },
    { x, y: width },
  ]
  const outlines = many
    ? [
        [
          { x: length, y: 0 },
          { x: outer, y: center },
          { x: length, y: width },
        ],
        [
          { x: outer, y: center },
          { x: length, y: center },
        ],
      ]
    : [bar(length)]
  if (!optional) outlines.push(bar(radius))
  return {
    kind: "cardinality",
    length,
    width,
    stroke,
    paths: outlines,
    ref: { x: length + stroke / 2, y: center },
    ...(optional ? { ring: { center: { x: radius, y: center }, radius } } : {}),
  }
}
