import { figureCaps, figureFacts as f } from "./facts.js"
import { type Flat, type Point, type View, circle, dot, hullOf, project, runsOf, toward } from "./camera.js"
import { type Prism, isCut } from "./prisms.js"
import type { Detail } from "./scene.js"

export type Stroke = { readonly points: readonly Flat[]; readonly closed: boolean }
export type Faces = {
  readonly hull: readonly Flat[]
  readonly outline: readonly Stroke[]
  readonly shades: readonly (readonly (readonly Flat[])[])[]
  readonly creases: readonly Stroke[]
}
export type Mark = { readonly points: readonly Point[]; readonly closed: boolean; readonly anchor: Point }

const shadeCount = f.shades
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scaled = (a: Point, by: number): Point => [a[0] * by, a[1] * by, a[2] * by]
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: Point): Point => scaled(a, 1 / (Math.hypot(...a) || 1))
const centreOf = (ring: readonly Point[]) => scaled(ring.reduce(add, [0, 0, 0]), 1 / ring.length)

function shadeOf(normal: Point, view: View): number | undefined {
  if (normal[2] > f.upward) return undefined
  if (normal[2] < -f.upward) return 0
  const flat = Math.hypot(normal[0], normal[1]) || 1
  const lit = ((normal[0] * -view.sinA + normal[1] * view.cosA) / flat + 1) / 2
  return Math.min(shadeCount - 1, Math.max(0, Math.floor(lit * shadeCount)))
}

function kept(points: readonly Flat[], cut: readonly boolean[], closed: boolean): readonly Stroke[] {
  const count = points.length
  const edges = closed ? count : count - 1
  const open = Array.from({ length: edges }, (_, at) => !(cut[at]! && cut[(at + 1) % count]!))
  if (open.every(Boolean)) return [{ points, closed }]
  const strokes: Stroke[] = []
  let run: Flat[] = []
  const start = closed ? open.findIndex((each) => !each) + 1 : 0
  for (let step = 0; step < edges; step += 1) {
    const at = (start + step) % count
    if (open[at % edges]) {
      if (run.length === 0) run.push(points[at]!)
      run.push(points[(at + 1) % count]!)
    } else if (run.length > 0) {
      strokes.push({ points: run, closed: false })
      run = []
    }
  }
  if (run.length > 0) strokes.push({ points: run, closed: false })
  return strokes
}

export function facesOf(prism: Prism, view: View): Faces {
  const { ring, along } = prism
  const count = ring.length
  const eye = toward(view)
  const centre = centreOf(ring)
  const axis = unit(along)
  const normals = ring.map((point, at) => {
    const next = ring[(at + 1) % count]!
    const normal = unit(cross(sub(next, point), axis))
    return dot(normal, sub(scaled(add(point, next), f.half), centre)) < 0 ? scaled(normal, -1) : normal
  })
  const capUp = dot(axis, eye) >= 0
  const nearRing = capUp ? ring.map((point) => add(point, along)) : ring
  const farRing = capUp ? ring : ring.map((point) => add(point, along))
  const [nearCut, farCut] = [nearRing.map((point) => isCut(prism, point)), farRing.map((point) => isCut(prism, point))]
  const [near, far] = [nearRing.map((point) => project(point, view)), farRing.map((point) => project(point, view))]
  const facing = normals.map((normal) => dot(normal, eye) > f.level)
  const sideCut = (at: number) => nearCut[at]! && nearCut[(at + 1) % count]! && farCut[at]! && farCut[(at + 1) % count]!
  const shades: Flat[][][] = Array.from({ length: shadeCount }, () => [])
  normals.forEach((normal, at) => {
    const shade = shadeOf(normal, view)
    const next = (at + 1) % count
    if (facing[at] && !sideCut(at) && shade !== undefined)
      shades[shade]!.push([near[at]!, near[next]!, far[next]!, far[at]!])
  })
  const capCut = nearCut.every(Boolean)
  const capShade = shadeOf(capUp ? axis : scaled(axis, -1), view)
  if (capShade !== undefined && !capCut && Math.abs(dot(axis, eye)) > f.level) shades[capShade]!.push([...near])
  const creases = capCut
    ? []
    : runsOf(facing, true).flatMap((run) =>
        kept(
          run.map((at) => near[at]!),
          run.map((at) => nearCut[at]!),
          false,
        ),
      )
  if (prism.inset !== undefined)
    creases.push(
      ...runsOf(facing, true).map((run) => ({
        points: run.map((at) => project(prism.inset![at]!, view)),
        closed: false,
      })),
    )
  const points = [...near, ...far]
  const cut = [...nearCut, ...farCut]
  const hull = hullOf(points)
  return {
    hull: hull.map((at) => points[at]!),
    outline: kept(
      hull.map((at) => points[at]!),
      hull.map((at) => cut[at]!),
      true,
    ),
    shades,
    creases,
  }
}

export function knurlOf(host: Prism, count: number, view: View): readonly Stroke[] {
  const part = host.part
  if (part.kind === "box") return []
  const eye = toward(view)
  const centre = centreOf(host.ring)
  const length = Math.hypot(...host.along)
  const axis = unit(host.along)
  const [u, v]: readonly [Point, Point] =
    part.kind === "cylinder"
      ? [
          [1, 0, 0],
          [0, 1, 0],
        ]
      : part.axis === "x"
        ? [
            [0, 1, 0],
            [0, 0, 1],
          ]
        : [
            [1, 0, 0],
            [0, 0, 1],
          ]
  const trim = 0
  const ends = isCut(host, centre) ? 0 : trim
  const tail = isCut(host, add(centre, host.along)) ? 0 : trim
  return Array.from({ length: count }, (_, at) => (at / count) * Math.PI * 2).flatMap((angle) => {
    const normal = add(scaled(u, Math.cos(angle)), scaled(v, Math.sin(angle)))
    if (dot(normal, eye) < f.knurlFacing) return []
    const base = add(centre, scaled(normal, part.radius))
    return [
      {
        points: [project(add(base, scaled(axis, ends)), view), project(add(base, scaled(axis, length - tail)), view)],
        closed: false,
      },
    ]
  })
}

const line = (a: Point, b: Point): Mark => ({ points: [a, b], closed: false, anchor: scaled(add(a, b), f.half) })

export function marksOf(
  detail: Exclude<Detail, { kind: "knurl" }>,
  by: Point,
  sizes: { readonly tail: number; readonly dot: number },
): { lines: readonly Mark[]; spots: readonly Mark[] } {
  const [x, y, z] = add(detail.at, by)
  const flat = (px: number, py: number): Point => [px, py, z]
  if (detail.kind === "ring") {
    const points = circle(x, y, detail.radius, f.circleSteps * 2).map(([px, py]) => flat(px, py))
    return { lines: [{ points, closed: true, anchor: [x, y, z] }], spots: [] }
  }
  if (detail.kind === "needle") {
    const angle = detail.turn * Math.PI * 2
    const [dx, dy] = [Math.sin(angle), -Math.cos(angle)]
    const tail = detail.length * sizes.tail
    return {
      lines: [line(flat(x - dx * tail, y - dy * tail), flat(x + dx * detail.length, y + dy * detail.length))],
      spots: [],
    }
  }
  if (detail.kind === "dots") {
    const size = detail.gap * sizes.dot
    const spots: Mark[] = []
    for (let row = 0; row < detail.rows; row += 1)
      for (let column = 0; column < detail.columns; column += 1) {
        const [cx, cy] = [x + column * detail.gap, y + row * detail.gap]
        spots.push({
          points: [flat(cx - size, cy), flat(cx, cy - size), flat(cx + size, cy), flat(cx, cy + size)],
          closed: true,
          anchor: [cx, cy, z],
        })
      }
    return { lines: [], spots }
  }
  const markAt = (index: number) => (detail.major > 0 && index % detail.major === 0 ? 2 : 1) * detail.mark
  if (detail.axis === "round")
    return {
      lines: Array.from({ length: detail.count }, (_, index) => {
        const angle = (index / detail.count) * Math.PI * 2
        const [dx, dy] = [Math.sin(angle), -Math.cos(angle)]
        const inner = detail.radius - markAt(index)
        return line(flat(x + dx * inner, y + dy * inner), flat(x + dx * detail.radius, y + dy * detail.radius))
      }),
      spots: [],
    }
  const marks = Math.min(Math.floor(detail.length / detail.every + f.level) + 1, figureCaps.marks)
  return {
    lines: Array.from({ length: marks }, (_, index) => {
      const along = index * detail.every
      const length = markAt(index)
      return detail.axis === "x"
        ? line(flat(x + along, y), flat(x + along, y + length))
        : line(flat(x, y + along), flat(x + length, y + along))
    }),
    spots: [],
  }
}
