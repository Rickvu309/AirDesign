import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { counts } from "../../tree/index.js"
import { type Emit, type Vertex, cross, dot3, face, length, meshFacts, quad, refuse, sub, unit } from "./mesh-math.js"

export type Shape = Readonly<Record<string, unknown>>

const fullTurn = 2 * Math.PI

export function amount(shape: Shape, key: string, least: number, most: number, fallback?: number): number {
  const value = shape[key]
  if (value === undefined && fallback !== undefined) return fallback
  if (typeof value !== "number" || !Number.isFinite(value) || value < least || value > most)
    refuse(`a ${String(shape.kind)} needs ${key} as a number from ${String(least)} to ${String(most)}`)
  return value
}

export function count(shape: Shape, key: string, least: number, most: number, fallback?: number): number {
  const value = amount(shape, key, least, most, fallback)
  if (!Number.isInteger(value))
    refuse(`a ${String(shape.kind)} needs ${key} as a whole number from ${String(least)} to ${String(most)}`)
  return value
}

export const segmentsOf = (shape: Shape, fallback: number) =>
  count(shape, "segments", meshFacts.fewestSegments, meshFacts.mostSegments, fallback)

export function choice<T extends string>(shape: Shape, key: string, options: readonly T[], fallback?: T): T {
  const value = shape[key]
  if (value === undefined && fallback !== undefined) return fallback
  if (typeof value !== "string" || !options.includes(value as T))
    refuse(`a ${String(shape.kind)} needs ${key} as one of ${options.map((option) => `"${option}"`).join(", ")}`)
  return value as T
}

export function flag(shape: Shape, key: string, fallback: boolean): boolean {
  const value = shape[key]
  if (value === undefined) return fallback
  if (typeof value !== "boolean") refuse(`a ${String(shape.kind)} takes ${key} as true or false`)
  return value
}

export const around = (radius: number, angle: number, z: number): Point => [
  radius * Math.cos(angle),
  radius * Math.sin(angle),
  z,
]

export const circle = (radius: number, z: number, segments: number): readonly Point[] =>
  Array.from({ length: segments }, (_, at) => around(radius, (fullTurn * at) / segments, z))

const angleOf = (p: Point) => {
  const angle = Math.atan2(p[1], p[0])
  return angle < 0 ? angle + fullTurn : angle
}

function ordered(loop: readonly Point[]): readonly { readonly p: Point; readonly a: number }[] {
  let first = 0
  loop.forEach((p, at) => {
    if (angleOf(p) < angleOf(loop[first]!)) first = at
  })
  const turned = [...loop.slice(first), ...loop.slice(0, first)]
  let last = -Infinity
  return turned.map((p) => {
    let a = angleOf(p)
    if (a < last - Math.PI) a += fullTurn
    last = a
    return { p, a }
  })
}

export function zip(outer: readonly Point[], inner: readonly Point[], up: boolean, emit: Emit) {
  const n: Point = [0, 0, up ? 1 : -1]
  const rim = ordered(outer)
  const hole = ordered(inner)
  const at = (loop: typeof rim, k: number) => ({
    p: loop[k % loop.length]!.p,
    a: loop[k % loop.length]!.a + fullTurn * Math.floor(k / loop.length),
  })
  const tri = (a: Point, b: Point, c: Point) => {
    if (length(cross(sub(b, a), sub(c, a))) > machineFacts.sliver) face(emit, { p: a, n }, { p: b, n }, { p: c, n })
  }
  let i = 0,
    j = 0
  while (i < rim.length || j < hole.length) {
    const nextRim = i < rim.length ? at(rim, i + 1).a : Infinity
    const nextHole = j < hole.length ? at(hole, j + 1).a : Infinity
    if (nextRim <= nextHole) {
      tri(at(rim, i).p, at(rim, i + 1).p, at(hole, j).p)
      i++
    } else {
      tri(at(rim, i).p, at(hole, j + 1).p, at(hole, j).p)
      j++
    }
  }
}

export function wall(lower: readonly Vertex[], upper: readonly Vertex[], emit: Emit) {
  for (let at = 0; at + 1 < lower.length; at++) {
    const a = lower[at]!,
      b = lower[at + 1]!,
      c = upper[at + 1]!,
      d = upper[at]!
    if (length(sub(a.p, b.p)) + length(sub(c.p, d.p)) > 0) quad(emit, a, b, c, d)
  }
}

export const ring = (radius: number, z: number, segments: number, inward: boolean): readonly Vertex[] =>
  Array.from({ length: segments + 1 }, (_, at) => {
    const angle = (fullTurn * at) / segments
    const n = around(inward ? -1 : 1, angle, 0)
    return { p: around(radius, angle, z), n }
  })

export function flat(emit: Emit, a: Vertex, b: Vertex, c: Vertex) {
  const n = cross(sub(b.p, a.p), sub(c.p, a.p))
  if (length(n) <= machineFacts.sliver) return
  const toward = dot3(n, [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]])
  const facing = unit(toward < 0 ? [-n[0], -n[1], -n[2]] : n)
  face(emit, { p: a.p, n: facing }, { p: b.p, n: facing }, { p: c.p, n: facing })
}

export const lifted =
  (emit: Emit, dz: number): Emit =>
  (a, b, c) => {
    const up = (v: Vertex): Vertex => ({ p: [v.p[0], v.p[1], v.p[2] + dz], n: v.n })
    emit(up(a), up(b), up(c))
  }

export const mirrored =
  (emit: Emit): Emit =>
  (a, b, c) => {
    const flip = (v: Vertex): Vertex => ({ p: [v.p[0], -v.p[1], v.p[2]], n: [v.n[0], -v.n[1], v.n[2]] })
    emit(flip(a), flip(c), flip(b))
  }

export type Spoke = { readonly angle: number; readonly radius: number; readonly n: Point }

export function hexagon(across: number, perSide: number): readonly Spoke[] {
  const spokes: Spoke[] = []
  for (let side = 0; side < machineFacts.sides; side++) {
    const middle = ((side + figureFacts.half) * fullTurn) / machineFacts.sides
    for (let at = 0; at <= perSide; at++) {
      const angle = ((side + at / perSide) * fullTurn) / machineFacts.sides
      spokes.push({ angle, radius: across / 2 / Math.cos(angle - middle), n: around(1, middle, 0) })
    }
  }
  return spokes
}

export function hexPrism(across: number, from: number, to: number, ends: readonly boolean[], emit: Emit) {
  const slope = Math.sqrt(figureFacts.triple)
  const lip = machineFacts.lip * across
  const [bottom, top] = ends
  const spokes = hexagon(across, machineFacts.perSide)
  const deepest = (to - from) / 2
  const cone = (angle: number, z: number, rise: number): Vertex => ({
    p: around(lip + Math.abs(z - (rise > 0 ? to : from)) * slope, angle, z),
    n: unit([Math.cos(angle), Math.sin(angle), rise]),
  })
  const crease = (spoke: Spoke, rise: number) => {
    const depth = Math.min((spoke.radius - lip) / slope, deepest)
    const z = rise > 0 ? to - depth : from + depth
    return { p: around(lip + depth * slope, spoke.angle, z), n: spoke.n }
  }
  const flatAt = (z: number) => spokes.map((spoke): Vertex => ({ p: around(spoke.radius, spoke.angle, z), n: spoke.n }))
  const lower = bottom ? spokes.map((spoke) => crease(spoke, -slope)) : flatAt(from)
  const upper = top ? spokes.map((spoke) => crease(spoke, slope)) : flatAt(to)
  const ring0 = bottom ? spokes.map((spoke) => cone(spoke.angle, from, -slope)) : lower
  const ring1 = top ? spokes.map((spoke) => cone(spoke.angle, to, slope)) : upper
  wall(lower, upper, emit)
  if (bottom)
    wall(
      ring0,
      lower.map((v, at) => ({ p: v.p, n: ring0[at]!.n })),
      emit,
    )
  if (top)
    wall(
      upper.map((v, at) => ({ p: v.p, n: ring1[at]!.n })),
      ring1,
      emit,
    )
  const rows = [ring0, ring1]
  return { bottom: rows[0]!.map((v) => v.p), top: rows[rows.length - 1]!.map((v) => v.p) }
}

export const machineFacts = counts({ lip: 0.475, perSide: 8, clearance: 0.03, sides: 6, sliver: 0.000025 })
