import { figureFacts as f } from "./facts.js"
import { type Flat, type View, convexHull, depthOf, project } from "./camera.js"
import { type Prism, split, splitAxes } from "./prisms.js"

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

function overlapping(a: readonly Flat[], b: readonly Flat[]): boolean {
  for (const ring of [a, b])
    for (const axis of normals(ring)) {
      const [a0, a1] = extent(a, axis)
      const [b0, b1] = extent(b, axis)
      if (a1 <= b0 + slack || b1 <= a0 + slack) return false
    }
  return true
}

function behind(a: Prism, b: Prism, view: View): boolean | undefined {
  if (a.z1 <= b.z0 + slack) return view.sinE > 0
  if (b.z1 <= a.z0 + slack) return view.sinE < 0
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

function graphOf(pieces: readonly Prism[], view: View) {
  const hulls = pieces.map(({ footprint, z0, z1 }) =>
    convexHull(footprint.flatMap(([x, y]) => [project([x, y, z0], view), project([x, y, z1], view)])),
  )
  const boxes = hulls.map((hull) => [...extent(hull, [1, 0]), ...extent(hull, [0, 1])] as const)
  const depths = pieces.map((piece) => centreDepth(piece, view))
  const before = pieces.map(() => new Set<number>())
  for (let i = 0; i < pieces.length; i += 1)
    for (let j = i + 1; j < pieces.length; j += 1) {
      const [ax0, ax1, ay0, ay1] = boxes[i]!
      const [bx0, bx1, by0, by1] = boxes[j]!
      if (ax1 <= bx0 || bx1 <= ax0 || ay1 <= by0 || by1 <= ay0 || !overlapping(hulls[i]!, hulls[j]!)) continue
      if (behind(pieces[i]!, pieces[j]!, view) ?? depths[i]! < depths[j]!) before[j]!.add(i)
      else before[i]!.add(j)
    }
  return { before, depths }
}

function sorted({ before, depths }: ReturnType<typeof graphOf>, breakCycles: boolean) {
  const done = new Set<number>()
  const order: number[] = []
  const waiting = before.map((set) => set.size)
  const after = before.map((): number[] => [])
  before.forEach((set, at) => set.forEach((other) => after[other]!.push(at)))
  const ready = new Set(waiting.flatMap((count, at) => (count === 0 ? [at] : [])))
  let cycles = 0
  while (order.length < before.length) {
    const pool = ready.size > 0 ? [...ready] : before.map((_, at) => at).filter((at) => !done.has(at))
    if (ready.size === 0) {
      if (!breakCycles) {
        let at = pool[0]!
        const path: number[] = []
        while (!path.includes(at)) {
          path.push(at)
          at = [...before[at]!].find((other) => !done.has(other))!
        }
        return { order, cycle: path.slice(path.indexOf(at)), cycles }
      }
      cycles += 1
    }
    const pick = pool.reduce((best, at) => (depths[at]! < depths[best]! ? at : best), pool[0]!)
    ready.delete(pick)
    done.add(pick)
    order.push(pick)
    for (const next of after[pick]!) {
      waiting[next]! -= 1
      if (waiting[next] === 0 && !done.has(next)) ready.add(next)
    }
  }
  return { order, cycle: undefined, cycles }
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

export function paintOrder(prisms: readonly Prism[], view: View) {
  let pieces = prisms
  const counts = new Map<string, number>()
  for (let splits = 0; ; splits += 1) {
    const graph = graphOf(pieces, view)
    const { order, cycle } = sorted(graph, false)
    if (cycle === undefined) return { pieces, order, cycles: 0 }
    const cut = cutFor(cycle.map((at) => pieces[at]!))
    if (cut === undefined || splits === mostSplits) {
      const broken = sorted(graph, true)
      return { pieces, order: broken.order, cycles: broken.cycles }
    }
    const part = cut.piece.part.name
    const count = (counts.get(part) ?? 1) + 1
    counts.set(part, count)
    const halves = split(cut.piece, cut.axis, cut.at, `${part} piece ${String(count)}`)
    pieces = pieces.flatMap((piece) => (piece === cut.piece ? halves : [piece]))
  }
}
