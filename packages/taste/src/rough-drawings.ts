import {
  type Doom,
  type Node,
  type NodeId,
  type PathSegment,
  type Point,
  type Product,
  deckProduct,
  descendantsOf,
  pathSegments,
  propOf,
} from "@airdesign/doom"

import { quote } from "./tree/index.js"

export type RoughDrawing = {
  readonly node: NodeId
  readonly code: "figure-facets" | "wavy-curve"
  readonly says: string
}

const limits = {
  degrees: 180 / Math.PI,
  samples: 12,
  fewestPoints: 5,
  wavySpans: 3,
  wavyTurn: 3,
  joints: 3,
  leastTurn: 3,
  mostTurn: 40,
  bulge: 1,
  bulgeShare: 8,
  body: 0.35,
} as const

const heading = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x)
const turned = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from)) * limits.degrees

type Cubic = Extract<PathSegment, { kind: "cubic" }>

function spanAt(from: Point, { c1, c2, to }: Cubic, t: number): Point {
  const u = 1 - t
  const mix = (axis: "x" | "y") =>
    u ** 3 * from[axis] + 3 * u * u * t * c1[axis] + 3 * u * t * t * c2[axis] + t ** 3 * to[axis]
  return { x: mix("x"), y: mix("y") }
}

function ripples(from: Point, span: Cubic, way: number) {
  const spots = Array.from({ length: limits.samples + 1 }, (_, at) => spanAt(from, span, at / limits.samples))
  const headings = spots.slice(1).map((to, at) => heading(spots[at]!, to))
  const back = headings.slice(1).reduce((sum, next, at) => sum + Math.max(0, -way * turned(headings[at]!, next)), 0)
  return back >= limits.wavyTurn
}

function wavy(node: Node): boolean {
  const geometry = propOf(node, "geometry")
  const box = propOf(node, "box")
  if (geometry?.kind !== "path" || box === undefined) return false
  const [start, ...rest] = pathSegments(geometry.d)
  const spans = rest.filter((segment) => segment.kind === "cubic")
  if (start?.kind !== "move" || spans.length !== rest.length || spans.length < limits.fewestPoints - 1) return false
  const scaled = ({ x, y }: Point) => ({ x: x * box.w, y: y * box.h })
  const drawn = spans.map(({ kind, c1, c2, to }) => ({ kind, c1: scaled(c1), c2: scaled(c2), to: scaled(to) }))
  const points = [scaled(start.to), ...drawn.map(({ to }) => to)]
  if (!points.every((point, at) => at === 0 || point.x > points[at - 1]!.x)) return false
  const chords = points.slice(1).map((to, at) => heading(points[at]!, to))
  const ways = chords.slice(1).map((next, at) => Math.sign(turned(chords[at]!, next)))
  const found = drawn.filter((span, at) => {
    const [before, after] = [ways[at - 1] ?? ways[at]!, ways[at] ?? ways[at - 1]!]
    return before === after && before !== 0 && ripples(points[at]!, span, before)
  })
  return found.length >= limits.wavySpans
}

type Row = readonly number[]
const isRow = (row: unknown): row is Row => Array.isArray(row) && row.every(Number.isFinite)
const rowsOf = (value: unknown): readonly Row[] => (Array.isArray(value) && value.every(isRow) ? value : [])

type Shape = Readonly<Record<string, unknown>>
type Span = readonly [number, number]
type Part = { readonly name: string; readonly shape: Shape; readonly at: Row; readonly turned: boolean }

const isPart = (part: unknown): part is { name: string; shape: Shape; at?: unknown; rotate?: unknown } => {
  if (typeof part !== "object" || part === null) return false
  const { name, shape } = part as { name?: unknown; shape?: unknown }
  return typeof name === "string" && typeof shape === "object" && shape !== null
}

const partOf = (part: unknown): readonly Part[] =>
  isPart(part)
    ? [{ name: part.name, shape: part.shape, at: isRow(part.at) ? part.at : [], turned: part.rotate !== undefined }]
    : []

const measured: ReadonlySet<unknown> = new Set([
  "box",
  "cylinder",
  "sphere",
  "torus",
  "lathe",
  "helix",
  "tube",
  "extrude",
  "loft",
  "mesh",
])

const plainlyPlaced = (part: unknown) => {
  if (!isPart(part) || !measured.has(part.shape.kind)) return false
  if (part.shape.kind === "mesh" && rowsOf(part.shape.vertices).length === 0) return false
  const { scale, repeat, group } = part as { scale?: unknown; repeat?: unknown; group?: unknown }
  return scale === undefined && repeat === undefined && group === undefined
}

const spanOf = (values: readonly number[]): Span => [Math.min(0, ...values), Math.max(0, ...values)]
const around = (reach: number): Span => [-reach, reach]

function spansOf({ shape, turned: rotated }: Part): readonly Span[] {
  const number = (key: string) => (Number.isFinite(shape[key]) ? Number(shape[key]) : 0)
  const rows = rowsOf(shape.sections ?? shape.profile)
  const [radius, tall] = [number("radius") + number("tube"), number("height") / 2]
  const listed = [...rowsOf(shape.points), ...rowsOf(shape.vertices), ...rowsOf(shape.outline)]
  const size = isRow(shape.size) ? shape.size : []
  const wide = Math.max(0, ...rows.flatMap((row) => row.slice(1, 3)))
  const spans = [0, 1, 2].map((axis): Span => {
    const each = [
      spanOf(listed.map((row) => row[axis] ?? 0)),
      around((size[axis] ?? 0) / 2),
      axis === 2 ? around(tall) : around(Math.max(radius, wide)),
      axis === 2 ? spanOf(rows.map((row) => row[0]!)) : around(0),
      shape.kind === "sphere" ? around(radius) : around(0),
    ]
    return [Math.min(...each.map(([from]) => from)), Math.max(...each.map(([, to]) => to))]
  })
  const furthest = Math.max(...spans.flat().map(Math.abs))
  return rotated ? spans.map(() => around(furthest)) : spans
}

function reachOf(parts: readonly Part[]): number {
  const placed = parts.map((part) =>
    spansOf(part).map(([from, to], axis) => [from, to].map((end) => end + (part.at[axis] ?? 0))),
  )
  return Math.max(
    ...[0, 1, 2].map((axis) => {
      const ends = placed.flatMap((spans) => spans[axis]!)
      return Math.max(...ends) - Math.min(...ends)
    }),
  )
}

function outlinesOf({ shape }: Part): readonly (readonly Point[])[] {
  const along = (rows: readonly Row[], pick: number) => rows.map((row) => ({ x: row[0]!, y: row[pick] ?? 0 }))
  if (shape.kind === "loft" && shape.smooth !== true) {
    const rows = rowsOf(shape.sections)
    return [along(rows, 1), along(rows, 2)]
  }
  return shape.kind === "lathe" ? [along(rowsOf(shape.profile), 1)] : []
}

function faceted(rows: readonly Point[], scale: number): boolean {
  let run = 0
  let way = 0
  for (let at = 1; at < rows.length - 1; at++) {
    const [a, b, c] = [rows[at - 1]!, rows[at]!, rows[at + 1]!]
    const turn = turned(heading(a, b), heading(b, c))
    const size = Math.abs(turn)
    const reach = Math.min(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - b.x, c.y - b.y)) * scale
    const seen =
      size >= limits.leastTurn &&
      size <= limits.mostTurn &&
      (reach * size) / limits.degrees / limits.bulgeShare >= limits.bulge
    run = seen ? (Math.sign(turn) === way ? run + 1 : 1) : 0
    way = Math.sign(turn)
    if (run >= limits.joints) return true
  }
  return false
}

function facets(node: Node): readonly RoughDrawing[] {
  const origin = propOf(node, "origin")
  const box = propOf(node, "box")
  const given = origin?.block === "figure" ? (origin.props as { parts?: unknown }).parts : undefined
  if (!Array.isArray(given) || box === undefined || !given.every(plainlyPlaced)) return []
  const parts = given.flatMap(partOf)
  const whole = reachOf(parts)
  const scale = Math.max(box.w, box.h) / whole
  return parts.flatMap((part): readonly RoughDrawing[] =>
    reachOf([part]) < whole * limits.body || !outlinesOf(part).some((rows) => faceted(rows, scale))
      ? []
      : [
          {
            node: node.id,
            code: "figure-facets",
            says: `${quote(part.name)} shows straight facets along its curved outline at this size. ${
              part.shape.kind === "loft"
                ? "Set smooth: true on its loft and give one section where each curve starts, peaks and ends."
                : "Compute its lathe profile in a loop, with 30 or more points along each curve."
            } If the corners are meant, leave them.`,
          },
        ],
  )
}

const roughIn = {
  deck: () => [],
  motion: () => [],
  page: (doom, slides) =>
    slides.flatMap((slide) =>
      descendantsOf(doom, slide)
        .filter((node) => propOf(node, "hidden") !== true)
        .flatMap((node): readonly RoughDrawing[] =>
          wavy(node)
            ? [
                {
                  node: node.id,
                  code: "wavy-curve",
                  says: `${quote(propOf(node, "name") ?? "The curve")} ripples between its points. Remove it and draw the points with draw({parent, paths: [{data: [[x,y], ...], stroke, strokeWidth}]}), which bends one way between them.`,
                },
              ]
            : facets(node),
        ),
    ),
} satisfies Record<Product, (doom: Doom, slides: readonly NodeId[]) => readonly RoughDrawing[]>

export const roughDrawings = (doom: Doom, slides: readonly NodeId[]): readonly RoughDrawing[] =>
  roughIn[deckProduct(doom)](doom, slides)
