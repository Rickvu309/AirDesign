import earcut from "earcut"

import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import {
  type Emit,
  type Pair,
  type Vertex,
  add,
  cross,
  dot3,
  edgeNormals,
  face,
  length,
  meshFacts,
  quad,
  radiansPer,
  refuse,
  scale,
  side,
  solidLoops,
  smoothed,
  sub,
  unit,
} from "./mesh-math.js"

const turnAt = (path: readonly Point[], at: number) => {
  if (at <= 0 || at >= path.length - 1) return 0
  const cos = dot3(unit(sub(path[at]!, path[at - 1]!)), unit(sub(path[at + 1]!, path[at]!)))
  return Math.acos(Math.max(-1, Math.min(1, cos))) / radiansPer
}

function spline(path: readonly Point[]): readonly Point[] {
  const last = path.length - 1
  const pick = (at: number): Point => {
    if (at < 0) return sub(scale(path[0]!, 2), path[1]!)
    if (at > last) return sub(scale(path[last]!, 2), path[last - 1]!)
    return path[at]!
  }
  const out: Point[] = [path[0]!]
  for (let at = 0; at < last; at++) {
    const p = [pick(at - 1), pick(at), pick(at + 1), pick(at + 2)] as const
    const knots = [0, 0, 0, 0]
    for (let k = 1; k < knots.length; k++) knots[k] = knots[k - 1]! + Math.sqrt(length(sub(p[k]!, p[k - 1]!)))
    const steps = Math.min(
      meshFacts.mostBends,
      Math.max(1, Math.ceil(Math.max(turnAt(path, at), turnAt(path, at + 1)) / meshFacts.bendStep)),
    )
    const lerp = (a: Point, b: Point, ta: number, tb: number, t: number) =>
      add(scale(a, (tb - t) / (tb - ta)), scale(b, (t - ta) / (tb - ta)))
    const [t0, t1, t2, t3] = knots as [number, number, number, number]
    for (let step = 1; step < steps; step++) {
      const t = t1 + ((t2 - t1) * step) / steps
      const a1 = lerp(p[0], p[1], t0, t1, t)
      const a2 = lerp(p[1], p[2], t1, t2, t)
      const a3 = lerp(p[2], p[figureFacts.triple], t2, t3, t)
      out.push(lerp(lerp(a1, a2, t0, t2, t), lerp(a2, a3, t1, t3, t), t1, t2, t))
    }
    out.push(path[at + 1]!)
  }
  return out
}

export type TubeFrames = {
  readonly points: readonly Point[]
  readonly tangents: readonly Point[]
  readonly around: readonly (readonly Point[])[]
}

export function tubeFrames(path: readonly Point[], segments: number, smooth: boolean): TubeFrames {
  for (let at = 0; at < path.length; at++) {
    if (at > 0 && length(sub(path[at]!, path[at - 1]!)) < figureFacts.smallest)
      refuse(`this tube has two neighbouring points closer than ${String(figureFacts.smallest)}: remove one`)
    if (turnAt(path, at) > meshFacts.reversal)
      refuse("this tube turns back on itself: add points so each bend turns less than a half turn")
  }
  const points = smooth ? spline(path) : path
  const last = points.length - 1
  const tangents = points.map((_, at) => unit(sub(points[Math.min(at + 1, last)]!, points[Math.max(at - 1, 0)]!)))
  const first = tangents[0]!
  let side = unit(cross(first, Math.abs(first[2]) < figureFacts.plainLimit ? [0, 0, 1] : [1, 0, 0]))
  const turn = (2 * Math.PI) / segments
  const around = tangents.map((along) => {
    side = unit(sub(side, scale(along, dot3(along, side))))
    const up = cross(along, side)
    return Array.from({ length: segments + 1 }, (_, step) =>
      add(scale(side, Math.cos(step * turn)), scale(up, Math.sin(step * turn))),
    )
  })
  return { points, tangents, around }
}

export function tube({ points, tangents, around }: TubeFrames, radius: number, emit: Emit) {
  const last = points.length - 1
  const segments = around[0]!.length - 1
  const rings = around.map((ring, at) => ring.map((n): Vertex => ({ p: add(points[at]!, scale(n, radius)), n })))
  for (let at = 0; at < last; at++)
    for (let step = 0; step < segments; step++)
      quad(emit, rings[at]![step]!, rings[at]![step + 1]!, rings[at + 1]![step + 1]!, rings[at + 1]![step]!)
  for (const [at, sign] of [
    [0, -1],
    [last, 1],
  ] as const) {
    const n = scale(tangents[at]!, sign)
    const centre: Vertex = { p: points[at]!, n }
    for (let step = 0; step < segments; step++)
      face(emit, centre, { p: rings[at]![step]!.p, n }, { p: rings[at]![step + 1]!.p, n })
  }
}

export function extrude(outline: readonly Pair[], holes: readonly (readonly Pair[])[], height: number, emit: Emit) {
  const loops = solidLoops(outline, holes)
  const flat = loops.flat()
  const starts = loops.slice(0, -1).map((_, at) => loops.slice(0, at + 1).reduce((sum, loop) => sum + loop.length, 0))
  const caps = earcut(flat.flat(), starts)
  const top = height / 2
  for (const [z, nz] of [
    [top, 1],
    [-top, -1],
  ] as const) {
    const n: Point = [0, 0, nz]
    const at = (index: number): Vertex => ({ p: [flat[index]![0], flat[index]![1], z], n })
    for (let k = 0; k < caps.length; k += figureFacts.triple) {
      const [a, b, c] = [caps[k]!, caps[k + 1]!, caps[k + 2]!]
      if (side(flat[a]!, flat[b]!, flat[c]!) !== 0) face(emit, at(a), at(b), at(c))
    }
  }
  for (const loop of loops) wall(loop, top, emit)
}

function wall(loop: readonly Pair[], top: number, emit: Emit) {
  const normals = edgeNormals(loop)
  const count = loop.length
  for (let at = 0; at < count; at++) {
    const next = (at + 1) % count
    const [ax, ay] = loop[at]!
    const [bx, by] = loop[next]!
    const [sx, sy] = smoothed(normals, at, (at + count - 1) % count)
    const [ex, ey] = smoothed(normals, at, next)
    quad(
      emit,
      { p: [ax, ay, -top], n: [sx, sy, 0] },
      { p: [bx, by, -top], n: [ex, ey, 0] },
      { p: [bx, by, top], n: [ex, ey, 0] },
      { p: [ax, ay, top], n: [sx, sy, 0] },
    )
  }
}
