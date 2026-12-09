import { figureFacts as f } from "./facts.js"
import { type Flat, type View, convexHull, depthOf, project } from "./camera.js"
import { type Prism, split, splitAxes } from "./prisms.js"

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

function behind(a: Prism, b: Prism, view: View, tally: Tally): boolean | undefined {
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

const centreDepth = (prism: Prism, view: View) => {
  const [sx, sy] = prism.footprint.reduce(([x, y], [px, py]) => [x + px, y + py], [0, 0])
  const count = prism.footprint.length
  return depthOf([sx / count, sy / count, (prism.z0 + prism.z1) / 2], view)
}

type Seen = {
  readonly piece: Prism
  readonly hull: Shape
  readonly box: readonly [number, number, number, number]
  readonly depth: number
}

function seenOf(piece: Prism, view: View): Seen {
  const { footprint, z0, z1 } = piece
  const hull = convexHull(footprint.flatMap(([x, y]) => [project([x, y, z0], view), project([x, y, z1], view)]))
  return {
    piece,
    hull: shapeOf(hull),
    box: [...extent(hull, [1, 0]), ...extent(hull, [0, 1])] as const,
    depth: centreDepth(piece, view),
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

  add(piece: Prism): number {
    const at = this.seen.length
    const mine = seenOf(piece, this.view)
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
      const first = behind(piece, other.piece, this.view, this.tally) ?? mine.depth < other.depth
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

function cutFor(cycle: readonly Prism[]) {
  let best: { readonly piece: Prism; readonly axis: 0 | 1 | 2; readonly at: number; readonly size: number } | undefined
  for (const piece of cycle)
    for (const axis of splitAxes(piece.part)) {
      const [low, high] = piece.bounds[axis]
      const size = high - low
      const inside = cycle
        .flatMap((other) => (other === piece ? [] : other.bounds[axis]))
        .filter((at) => at > low + slack && at < high - slack)
      if (inside.length === 0 || (best !== undefined && size <= best.size)) continue
      const middle = (low + high) * f.half
      const at = inside.reduce((closest, each) =>
        Math.abs(each - middle) < Math.abs(closest - middle) ? each : closest,
      )
      best = { piece, axis, at, size }
    }
  return best
}

export type Painted = {
  readonly pieces: readonly Prism[]
  readonly order: readonly number[]
  readonly cycles: number
  readonly stuck?: readonly string[]
  readonly tangled?: readonly string[]
}

export function paintOrder(prisms: readonly Prism[], view: View, tally: Tally): Painted {
  const graph = new Order(view, tally)
  for (const prism of prisms) graph.add(prism)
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
    const [low, high] = split(cut.piece, cut.axis, cut.at, `${part} piece ${String(count)}`)
    graph.drop(cycle[ring.indexOf(cut.piece)]!)
    graph.add(low)
    graph.add(high)
  }
}
