import { figureFacts as f } from "./facts.js"
import { type Flat, type Point, type View, convexHull, depthOf, dot, project, toward } from "./camera.js"
import { type Prism, split, splitAxes } from "./prisms.js"
import { type Plane, type Round, cuttable, splitRound } from "./round.js"

export type Piece = Prism | Round
export const isRound = (piece: Piece): piece is Round => "stations" in piece

export type Tally = { work: number; readonly limit: number }

const { slack, mostSplits } = f

function extent(points: readonly Flat[], [ux, uy]: Flat): readonly [number, number] {
  let low = Infinity
  let high = -Infinity
  for (const [x, y] of points) {
    const along = x * ux + y * uy
    low = Math.min(low, along)
    high = Math.max(high, along)
  }
  return [low, high]
}

function* normals(ring: readonly Flat[]): Generator<Flat> {
  for (let at = 0; at < ring.length; at += 1) {
    const [x0, y0] = ring[at]!
    const [x1, y1] = ring[(at + 1) % ring.length]!
    const length = Math.hypot(x1 - x0, y1 - y0)
    if (length > 0) yield [-(y1 - y0) / length, (x1 - x0) / length]
  }
}

type Shape = { readonly xy: Float64Array; readonly axes: Float64Array; readonly own: Float64Array }

function shapeOf(hull: readonly Flat[]): Shape {
  const xy = Float64Array.from(hull.flat())
  const axes: number[] = []
  for (const axis of normals(hull)) axes.push(...axis)
  const own = new Float64Array(axes.length)
  for (let at = 0; at < axes.length; at += 2) {
    const [low, high] = extent(hull, [axes[at]!, axes[at + 1]!])
    own[at] = low
    own[at + 1] = high
  }
  return { xy, axes: Float64Array.from(axes), own }
}

function apartAlong(a: Shape, b: Shape): boolean {
  const { axes, own } = a
  const { xy } = b
  for (let at = 0; at < axes.length; at += 2) {
    const [ux, uy] = [axes[at]!, axes[at + 1]!]
    let low = Infinity
    let high = -Infinity
    for (let point = 0; point < xy.length; point += 2) {
      const along = xy[point]! * ux + xy[point + 1]! * uy
      if (along < low) low = along
      if (along > high) high = along
    }
    if (own[at + 1]! <= low + slack || high <= own[at]! + slack) return true
  }
  return false
}

function overlapping(a: Shape, b: Shape, tally: Tally): boolean {
  tally.work += a.axes.length * b.xy.length + b.axes.length * a.xy.length
  return !apartAlong(a, b) && !apartAlong(b, a)
}

function behindPrisms(a: Prism, b: Prism, view: View, tally: Tally): boolean | undefined {
  if (a.z1 <= b.z0 + slack) return view.sinE > 0
  if (b.z1 <= a.z0 + slack) return view.sinE < 0
  tally.work += (a.footprint.length + b.footprint.length) ** 2
  for (const ring of [a.footprint, b.footprint])
    for (const axis of normals(ring)) {
      const facing = axis[0] * view.cosA + axis[1] * view.sinA
      if (Math.abs(facing) < f.level) continue
      const [a0, a1] = extent(a.footprint, axis)
      const [b0, b1] = extent(b.footprint, axis)
      if (a1 <= b0 + slack) return facing > 0
      if (b1 <= a0 + slack) return facing < 0
    }
  return undefined
}

const planeCache = new WeakMap<Prism, readonly Plane[]>()

function planesOfPrism(prism: Prism): readonly Plane[] {
  const known = planeCache.get(prism)
  if (known !== undefined) return known
  const { ring, along } = prism
  const centre = ring.reduce<Point>(
    (sum, point) => [sum[0] + point[0], sum[1] + point[1], sum[2] + point[2]],
    [0, 0, 0],
  )
  const middle: Point = [
    centre[0] / ring.length + along[0] / 2,
    centre[1] / ring.length + along[1] / 2,
    centre[2] / ring.length + along[2] / 2,
  ]
  const planes: Plane[] = []
  const push = (normal: Point, at: Point) => {
    const size = Math.hypot(...normal)
    if (size <= f.level) return
    const n: Point = [normal[0] / size, normal[1] / size, normal[2] / size]
    const flip = dot(n, middle) - dot(n, at) > 0 ? -1 : 1
    planes.push([n[0] * flip, n[1] * flip, n[2] * flip, dot(n, at) * flip])
  }
  ring.forEach((point, at) => {
    const next = ring[(at + 1) % ring.length]!
    const edge: Point = [next[0] - point[0], next[1] - point[1], next[2] - point[2]]
    push(
      [
        edge[1] * along[2] - edge[2] * along[1],
        edge[2] * along[0] - edge[0] * along[2],
        edge[0] * along[1] - edge[1] * along[0],
      ],
      point,
    )
  })
  push(along, ring[0]!)
  push(along, [ring[0]![0] + along[0], ring[0]![1] + along[1], ring[0]![2] + along[2]])
  planeCache.set(prism, planes)
  return planes
}

export const planesOf = (piece: Piece): readonly Plane[] => (isRound(piece) ? piece.planes : planesOfPrism(piece))

export const pointsOf = (piece: Piece): readonly Point[] =>
  isRound(piece)
    ? piece.points
    : piece.footprint.flatMap(([x, y]): Point[] => [
        [x, y, piece.z0],
        [x, y, piece.z1],
      ])

export function spanOf(planes: readonly Plane[], view: View, [sx, sy]: Flat): readonly [number, number] | undefined {
  const { sinA, cosA, sinE, cosE } = view
  const origin: Point = [sx * sinA + sy * cosA * sinE, -sx * cosA + sy * sinA * sinE, -sy * cosE]
  const step = toward(view)
  let [low, high] = [-Infinity, Infinity]
  for (const [nx, ny, nz, d] of planes) {
    const slope = nx * step[0] + ny * step[1] + nz * step[2]
    const room = d - (nx * origin[0] + ny * origin[1] + nz * origin[2])
    if (Math.abs(slope) < f.level) {
      if (room < 0) return undefined
      continue
    }
    if (slope > 0) high = Math.min(high, room / slope)
    else low = Math.max(low, room / slope)
  }
  return high - low > slack ? [low, high] : undefined
}

function clipped(subject: readonly Flat[], against: readonly Flat[]): readonly Flat[] {
  let out = subject
  for (let at = 0; at < against.length && out.length > 0; at += 1) {
    const [ax, ay] = against[at]!
    const [bx, by] = against[(at + 1) % against.length]!
    const side = ([x, y]: Flat) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    const next: Flat[] = []
    out.forEach((point, index) => {
      const after = out[(index + 1) % out.length]!
      const [here, there] = [side(point), side(after)]
      if (here >= 0) next.push(point)
      if (here >= 0 !== there >= 0) {
        const share = here / (here - there)
        next.push([point[0] + (after[0] - point[0]) * share, point[1] + (after[1] - point[1]) * share])
      }
    })
    out = next
  }
  return out
}

function centroidOf(polygon: readonly Flat[]): Flat | undefined {
  let [area, cx, cy] = [0, 0, 0]
  polygon.forEach(([x0, y0], at) => {
    const [x1, y1] = polygon[(at + 1) % polygon.length]!
    const cross = x0 * y1 - x1 * y0
    area += cross
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  })
  return Math.abs(area) < slack ? undefined : [cx / (f.triple * area), cy / (f.triple * area)]
}

export function overlapOnScreen(a: Piece, b: Piece, view: View): boolean {
  const [x, y] = [a, b].map((piece) => convexHull(pointsOf(piece).map((point) => project(point, view))))
  return centroidOf(clipped(x!, y!)) !== undefined
}

function behind(a: Seen, b: Seen, view: View, tally: Tally): boolean | undefined {
  if (!isRound(a.piece) && !isRound(b.piece)) return behindPrisms(a.piece, b.piece, view, tally)
  const [za, zb] = [a.piece.bounds[2], b.piece.bounds[2]]
  if (za[1] <= zb[0] + slack) return view.sinE > 0
  if (zb[1] <= za[0] + slack) return view.sinE < 0
  const [pa, pb] = [planesOf(a.piece), planesOf(b.piece)]
  tally.work += a.flat.length * b.flat.length * f.clipWork + (pa.length + pb.length) * f.rayWork
  const middle = centroidOf(clipped(a.flat, b.flat))
  if (middle === undefined) return undefined
  const [first, second] = [spanOf(pa, view, middle), spanOf(pb, view, middle)]
  if (first === undefined || second === undefined) return undefined
  return first[0] + first[1] < second[0] + second[1]
}

const centreDepth = (prism: Prism, view: View) => {
  const [sx, sy] = prism.footprint.reduce(([x, y], [px, py]) => [x + px, y + py], [0, 0])
  const count = prism.footprint.length
  return depthOf([sx / count, sy / count, (prism.z0 + prism.z1) / 2], view)
}

type Seen = {
  readonly piece: Piece
  readonly flat: readonly Flat[]
  readonly hull: Shape
  readonly box: readonly [number, number, number, number]
  readonly depth: number
}

function seenOf(piece: Piece, view: View, tally: Tally): Seen {
  const points = pointsOf(piece)
  if (isRound(piece)) tally.work += points.length * f.hullWork
  const hull = convexHull(points.map((point) => project(point, view)))
  const depth = isRound(piece)
    ? points.reduce((sum, point) => sum + depthOf(point, view), 0) / points.length
    : centreDepth(piece, view)
  return {
    piece,
    flat: hull,
    hull: shapeOf(hull),
    box: [...extent(hull, [1, 0]), ...extent(hull, [0, 1])] as const,
    depth,
  }
}

class Order {
  readonly seen: (Seen | undefined)[] = []
  readonly before: Set<number>[] = []
  readonly after: Set<number>[] = []

  readonly view: View
  readonly tally: Tally

  constructor(view: View, tally: Tally) {
    this.view = view
    this.tally = tally
  }

  add(piece: Piece): number {
    const at = this.seen.length
    const mine = seenOf(piece, this.view, this.tally)
    this.seen.push(mine)
    this.before.push(new Set())
    this.after.push(new Set())
    this.seen.forEach((other, index) => {
      if (other === undefined || index === at) return
      this.tally.work += 1
      const [ax0, ax1, ay0, ay1] = mine.box
      const [bx0, bx1, by0, by1] = other.box
      if (ax1 <= bx0 || bx1 <= ax0 || ay1 <= by0 || by1 <= ay0) return
      if (!overlapping(mine.hull, other.hull, this.tally)) return
      const first = behind(mine, other, this.view, this.tally) ?? mine.depth < other.depth
      if (first) this.link(at, index)
      else this.link(index, at)
    })
    return at
  }

  link(back: number, front: number) {
    this.before[front]!.add(back)
    this.after[back]!.add(front)
  }

  drop(at: number) {
    for (const back of this.before[at]!) this.after[back]!.delete(at)
    for (const front of this.after[at]!) this.before[front]!.delete(at)
    this.before[at]!.clear()
    this.after[at]!.clear()
    this.seen[at] = undefined
  }

  sorted(breakCycles: boolean) {
    const live = this.seen.flatMap((seen, at) => (seen === undefined ? [] : [at]))
    const waiting = new Map(live.map((at) => [at, this.before[at]!.size]))
    const ready = new Set(live.filter((at) => waiting.get(at) === 0))
    const done = new Set<number>()
    const order: number[] = []
    const depth = (at: number) => this.seen[at]!.depth
    let cycles = 0
    while (order.length < live.length) {
      this.tally.work += 1
      const pool = ready.size > 0 ? [...ready] : live.filter((at) => !done.has(at))
      if (ready.size === 0) {
        if (!breakCycles) {
          let at = pool[0]!
          const path: number[] = []
          while (!path.includes(at)) {
            path.push(at)
            at = [...this.before[at]!].find((other) => !done.has(other))!
          }
          return { order, cycle: path.slice(path.indexOf(at)), cycles }
        }
        cycles += 1
      }
      const pick = pool.reduce((best, at) => (depth(at) < depth(best) ? at : best), pool[0]!)
      ready.delete(pick)
      done.add(pick)
      order.push(pick)
      for (const next of this.after[pick]!) {
        this.tally.work += 1
        const left = waiting.get(next)! - 1
        waiting.set(next, left)
        if (left === 0 && !done.has(next)) ready.add(next)
      }
    }
    return { order, cycle: undefined, cycles }
  }
}

type Cut = { readonly piece: Piece; readonly axis: 0 | 1 | 2 | Point; readonly at: number; readonly size: number }

function extentAlong(piece: Piece, axis: 0 | 1 | 2 | Point): readonly [number, number] {
  if (typeof axis === "number") return piece.bounds[axis]
  let [low, high] = [Infinity, -Infinity]
  for (const point of pointsOf(piece)) {
    const along = dot(point, axis)
    ;[low, high] = [Math.min(low, along), Math.max(high, along)]
  }
  return [low, high]
}

function cutFor(cycle: readonly Piece[]) {
  let best: Cut | undefined
  for (const piece of cycle) {
    const options: readonly (readonly [0 | 1 | 2 | Point, readonly [number, number]])[] = isRound(piece)
      ? [[piece.axis, cuttable(piece)]]
      : splitAxes(piece.part).map((axis) => [axis, piece.bounds[axis]] as const)
    for (const [axis, [low, high]] of options) {
      const size = high - low
      const inside = cycle
        .flatMap((other) => (other === piece ? [] : extentAlong(other, axis)))
        .filter((at) => at > low + slack && at < high - slack)
      if (inside.length === 0 || (best !== undefined && size <= best.size)) continue
      const middle = (low + high) * f.half
      const at = inside.reduce((closest, each) =>
        Math.abs(each - middle) < Math.abs(closest - middle) ? each : closest,
      )
      best = { piece, axis, at, size }
    }
  }
  return best
}

export type Painted = {
  readonly pieces: readonly Piece[]
  readonly order: readonly number[]
  readonly cycles: number
  readonly stuck?: readonly string[]
  readonly tangled?: readonly string[]
  readonly slow?: true
}

export function paintOrder(prisms: readonly Piece[], view: View, tally: Tally): Painted {
  const graph = new Order(view, tally)
  const round = prisms.some(isRound)
  for (const prism of prisms) {
    graph.add(prism)
    if (round && tally.work > tally.limit) return { pieces: [], order: [], cycles: 0, slow: true }
  }
  const counts = new Map<string, number>()
  const result = (breakCycles: boolean, stuck?: readonly string[], tangled?: readonly string[]): Painted => {
    const live = graph.seen.flatMap((seen, at) => (seen === undefined ? [] : [at]))
    const index = new Map(live.map((at, place) => [at, place]))
    const { order, cycles } = graph.sorted(breakCycles)
    return {
      pieces: live.map((at) => graph.seen[at]!.piece),
      order: order.map((at) => index.get(at)!),
      cycles,
      ...(stuck === undefined ? {} : { stuck }),
      ...(tangled === undefined ? {} : { tangled }),
    }
  }
  for (let splits = 0; ; splits += 1) {
    const { cycle } = graph.sorted(false)
    if (cycle === undefined) return result(false)
    const ring = cycle.map((at) => graph.seen[at]!.piece)
    if (tally.work > tally.limit) return result(true, [...new Set(ring.map(({ part }) => part.name))])
    const cut = cutFor(ring)
    if (cut === undefined || splits === mostSplits)
      return result(true, undefined, [...new Set(ring.map(({ part }) => part.name))])
    const part = cut.piece.part.name
    const count = (counts.get(part) ?? 1) + 1
    counts.set(part, count)
    const name = `${part} piece ${String(count)}`
    const [low, high] =
      isRound(cut.piece) || typeof cut.axis !== "number"
        ? splitRound(cut.piece as Round, cut.at, name)
        : split(cut.piece, cut.axis, cut.at, name)
    graph.drop(cycle[ring.indexOf(cut.piece)]!)
    graph.add(low)
    graph.add(high)
  }
}
