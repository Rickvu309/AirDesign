import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import {
  type Emit,
  type Vertex,
  add,
  cross,
  face,
  length,
  meshFacts,
  quad,
  refuse,
  scale,
  sub,
  unit,
} from "./mesh-math.js"
import type { Shape } from "./mesh-machine-kit.js"
import { tube, tubeFrames } from "./mesh-sweep.js"
import { counts } from "../../tree/index.js"

export const arrowFields = ["points", "arc", "radius", "head", "both", "segments"]

const arrowFacts = counts({
  flare: 2.5,
  long: 6,
  fewestDegrees: 10,
  mostDegrees: 350,
  arcStep: 10,
  half: 0.5,
  mostPoints: 32,
  spanSteps: 10,
})

const number = (value: unknown, least: number, most: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= least && value <= most

function pathOf(shape: Shape): readonly Point[] {
  if (shape.points !== undefined && shape.arc !== undefined) refuse("an arrow takes points or arc, not both")
  if (shape.arc !== undefined) {
    const arc = shape.arc
    if (
      !Array.isArray(arc) ||
      arc.length !== 2 ||
      !number(arc[0], figureFacts.smallest, figureFacts.reach) ||
      !number(arc[1], arrowFacts.fewestDegrees, arrowFacts.mostDegrees)
    )
      refuse(
        `an arrow needs arc as [radius, degrees], radius up to ${String(figureFacts.reach)} and degrees from ${String(arrowFacts.fewestDegrees)} to ${String(arrowFacts.mostDegrees)}`,
      )
    const [radius, degrees] = arc as unknown as readonly [number, number]
    const steps = Math.ceil(degrees / arrowFacts.arcStep)
    return Array.from({ length: steps + 1 }, (_, at): Point => {
      const angle = (((degrees * at) / steps) * Math.PI) / (2 * figureFacts.quarterTurn)
      return [radius * Math.cos(angle), radius * Math.sin(angle), 0]
    })
  }
  const points = shape.points
  if (!Array.isArray(points) || points.length < 2 || points.length > arrowFacts.mostPoints)
    refuse(
      `an arrow needs points as a list of 2 to ${String(arrowFacts.mostPoints)} [x, y, z] entries, or arc as [radius, degrees]`,
    )
  return (points as readonly unknown[]).map((entry): Point => {
    if (
      !Array.isArray(entry) ||
      entry.length !== figureFacts.triple ||
      !entry.every((value) => number(value, -figureFacts.reach, figureFacts.reach))
    )
      refuse(
        `give each arrow point as [x, y, z], each from -${String(figureFacts.reach)} to ${String(figureFacts.reach)}`,
      )
    return entry as unknown as Point
  })
}

function dense(path: readonly Point[]): readonly Point[] {
  const last = path.length - 1
  const pick = (at: number): Point =>
    at < 0 ? sub(scale(path[0]!, 2), path[1]!) : at > last ? sub(scale(path[last]!, 2), path[last - 1]!) : path[at]!
  const out: Point[] = [path[0]!]
  const lerp = (a: Point, b: Point, ta: number, tb: number, t: number) =>
    add(scale(a, (tb - t) / (tb - ta)), scale(b, (t - ta) / (tb - ta)))
  for (let at = 0; at < last; at++) {
    const p = [pick(at - 1), pick(at), pick(at + 1), pick(at + 2)] as const
    const knots = [0, 0, 0, 0]
    for (let k = 1; k < knots.length; k++)
      knots[k] = knots[k - 1]! + Math.max(Math.sqrt(length(sub(p[k]!, p[k - 1]!))), figureFacts.smallest)
    const [t0, t1, t2, t3] = knots as [number, number, number, number]
    for (let step = 1; step < arrowFacts.spanSteps; step++) {
      const t = t1 + ((t2 - t1) * step) / arrowFacts.spanSteps
      const a1 = lerp(p[0], p[1], t0, t1, t)
      const a2 = lerp(p[1], p[2], t1, t2, t)
      const a3 = lerp(p[2], p[figureFacts.triple], t2, t3, t)
      out.push(lerp(lerp(a1, a2, t0, t2, t), lerp(a2, a3, t1, t3, t), t1, t2, t))
    }
    out.push(path[at + 1]!)
  }
  return out
}

function cutAt(path: readonly Point[], from: number, to: number): readonly Point[] {
  const out: Point[] = []
  let walked = 0
  const keep = (p: Point) => {
    const last = out.at(-1)
    if (!last || length(sub(p, last)) >= figureFacts.smallest * 2) out.push(p)
  }
  for (let at = 1; at < path.length; at++) {
    const a = path[at - 1]!,
      b = path[at]!
    const step = length(sub(b, a))
    const start = walked,
      end = walked + step
    const along = (t: number) => add(a, scale(sub(b, a), (t - start) / step))
    if (end > from && start < to) {
      keep(start >= from ? a : along(from))
      if (end > to) keep(along(to))
    }
    walked = end
  }
  const last = path.at(-1)!
  if (walked <= to && out.length) keep(last)
  return out
}

function cone(base: Point, tip: Point, radius: number, segments: number, emit: Emit) {
  const axis = sub(tip, base)
  const height = length(axis)
  const along = unit(axis)
  const side = unit(cross(along, Math.abs(along[2]) < figureFacts.plainLimit ? [0, 0, 1] : [1, 0, 0]))
  const up = cross(along, side)
  const turn = (2 * Math.PI) / segments
  const rim = Array.from({ length: segments + 1 }, (_, step) =>
    add(scale(side, Math.cos(step * turn)), scale(up, Math.sin(step * turn))),
  )
  const back = scale(along, -1)
  const centre: Vertex = { p: base, n: back }
  for (let step = 0; step < segments; step++) {
    const a = rim[step]!,
      b = rim[step + 1]!
    face(emit, centre, { p: add(base, scale(a, radius)), n: back }, { p: add(base, scale(b, radius)), n: back })
    const slope = (n: Point) => unit(add(scale(n, height), scale(along, radius)))
    const middle = slope(unit(add(a, b)))
    quad(
      emit,
      { p: add(base, scale(a, radius)), n: slope(a) },
      { p: add(base, scale(b, radius)), n: slope(b) },
      { p: tip, n: middle },
      { p: tip, n: middle },
    )
  }
}

export function arrow(shape: Shape, emit: Emit) {
  const radius = shape.radius
  if (!number(radius, figureFacts.smallest, figureFacts.reach))
    refuse(`an arrow needs radius as a number from ${String(figureFacts.smallest)} to ${String(figureFacts.reach)}`)
  const head = shape.head ?? (radius as number) * arrowFacts.long
  if (!number(head, figureFacts.smallest, figureFacts.reach))
    refuse(`an arrow needs head as a length from ${String(figureFacts.smallest)} to ${String(figureFacts.reach)}`)
  if (shape.both !== undefined && typeof shape.both !== "boolean") refuse("an arrow's both is true or false")
  const segments = shape.segments ?? meshFacts.tubeSegments
  if (!Number.isInteger(segments) || !number(segments, meshFacts.fewestSegments, meshFacts.mostSegments))
    refuse(
      `an arrow needs segments as a whole number from ${String(meshFacts.fewestSegments)} to ${String(meshFacts.mostSegments)}`,
    )
  const given = pathOf(shape)
  tubeFrames(given, segments as number, false)
  const path = shape.arc === undefined ? dense(given) : given
  const total = path.slice(1).reduce((sum, p, at) => sum + length(sub(p, path[at]!)), 0)
  const ends = shape.both === true ? 2 : 1
  if ((head as number) * ends > total * arrowFacts.half)
    refuse(
      `this arrow's head is ${String(head)} long, longer than half the arrow: lower head or radius, or lengthen the path to more than ${String((head as number) * ends * 2)}`,
    )
  const start = shape.both === true ? (head as number) : 0
  const stop = total - (head as number)
  const shaft = cutAt(path, start, stop)
  tube(tubeFrames(shaft, segments as number, false), radius as number, emit)
  const wide = (radius as number) * arrowFacts.flare
  cone(shaft.at(-1)!, path.at(-1)!, wide, segments as number, emit)
  if (shape.both === true) cone(shaft[0]!, path[0]!, wide, segments as number, emit)
}
