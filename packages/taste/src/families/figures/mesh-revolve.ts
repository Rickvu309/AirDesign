import earcut from "earcut"

import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import {
  type Emit,
  type Pair,
  type Vertex,
  add,
  creaseCos,
  edgeNormals,
  face,
  meshFacts,
  quad,
  radiansPer,
  scale,
  simpleLoop,
  smoothed,
} from "./mesh-math.js"

type Ring = { readonly r: number; readonly z: number; readonly nr: number; readonly nz: number }
type Band = readonly [Ring, Ring]

const fullTurn = 2 * figureFacts.halfTurn

const ring = (r: number, z: number, nr: number, nz: number): Ring => ({ r, z, nr, nz })

export function revolve(bands: readonly Band[], segments: number, emit: Emit, sweep: number = fullTurn) {
  const whole = sweep >= fullTurn
  const steps = whole ? segments : Math.max(1, Math.ceil((segments * sweep) / fullTurn))
  const turn = ((whole ? fullTurn : sweep) * radiansPer) / steps
  const cosines = Array.from({ length: steps + 1 }, (_, at) => Math.cos(at * turn))
  const sines = Array.from({ length: steps + 1 }, (_, at) => Math.sin(at * turn))
  const at = ({ r, z, nr, nz }: Ring, c: number, s: number): Vertex => ({
    p: [r * c, r * s, z] as Point,
    n: [nr * c, nr * s, nz] as Point,
  })
  for (const [a, b] of bands) {
    const onAxisA = a.r <= 0
    const onAxisB = b.r <= 0
    if (onAxisA && onAxisB) continue
    for (let step = 0; step < steps; step++) {
      const c0 = cosines[step]!
      const s0 = sines[step]!
      const c1 = cosines[step + 1]!
      const s1 = sines[step + 1]!
      const mid = (step + figureFacts.half) * turn
      const cm = Math.cos(mid)
      const sm = Math.sin(mid)
      if (onAxisA) face(emit, at(a, cm, sm), at(b, c0, s0), at(b, c1, s1))
      else if (onAxisB) face(emit, at(a, c0, s0), at(a, c1, s1), at(b, cm, sm))
      else quad(emit, at(a, c0, s0), at(a, c1, s1), at(b, c1, s1), at(b, c0, s0))
    }
  }
  if (!whole)
    for (const [c, s, sign] of [
      [1, 0, -1],
      [cosines[steps]!, sines[steps]!, 1],
    ] as const)
      cap(bands, c, s, sign, emit)
}

function cap(bands: readonly Band[], c: number, s: number, sign: number, emit: Emit) {
  const loop: Pair[] = []
  const same = (p: Pair, q: Pair) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < figureFacts.level
  for (const point of bands.flatMap(([a, b]): Pair[] => [
    [Math.max(0, a.r), a.z],
    [Math.max(0, b.r), b.z],
  ]))
    if (!loop.length || !same(loop[loop.length - 1]!, point)) loop.push(point)
  while (loop.length > 1 && same(loop[0]!, loop[loop.length - 1]!)) loop.pop()
  const n: Point = [-s * sign, c * sign, 0]
  const at = (index: number): Vertex => ({ p: [loop[index]![0] * c, loop[index]![0] * s, loop[index]![1]], n })
  const corners = earcut(loop.flat())
  for (let k = 0; k + 2 < corners.length; k += figureFacts.triple)
    face(emit, at(corners[k]!), at(corners[k + 1]!), at(corners[k + 2]!))
}

export function helix(radius: number, tubeRadius: number, height: number, turns: number, segments: number, emit: Emit) {
  const steps = Math.max(1, Math.ceil(turns * segments))
  const sweep = 2 * Math.PI * turns
  const rise = height / sweep
  const long = Math.hypot(radius, rise)
  const around = (2 * Math.PI) / meshFacts.tubeSegments
  const frames = Array.from({ length: steps + 1 }, (_, at) => {
    const angle = (sweep * at) / steps
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const centre: Point = [radius * c, radius * s, height * (at / steps - 1 / 2)]
    const along: Point = [(-radius * s) / long, (radius * c) / long, rise / long]
    const ring = Array.from({ length: meshFacts.tubeSegments + 1 }, (_, step): Vertex => {
      const k = Math.cos(step * around)
      const j = Math.sin(step * around) / long
      const n: Point = [-c * k + rise * s * j, -s * k - rise * c * j, radius * j]
      return { p: add(centre, scale(n, tubeRadius)), n }
    })
    return { centre, along, ring }
  })
  for (let at = 0; at < steps; at++)
    for (let step = 0; step < meshFacts.tubeSegments; step++) {
      const a = frames[at]!.ring
      const b = frames[at + 1]!.ring
      quad(emit, a[step]!, a[step + 1]!, b[step + 1]!, b[step]!)
    }
  for (const [{ centre, along, ring }, sign] of [
    [frames[0]!, -1],
    [frames[steps]!, 1],
  ] as const) {
    const n = scale(along, sign)
    for (let step = 0; step < meshFacts.tubeSegments; step++)
      face(emit, { p: centre, n }, { p: ring[step]!.p, n }, { p: ring[step + 1]!.p, n })
  }
}

const chain = (rings: readonly Ring[]): readonly Band[] => rings.slice(1).map((next, at) => [rings[at]!, next])

export function sphereBands(radius: number, segments: number): readonly Band[] {
  const rows = Math.ceil(segments / 2)
  return chain(
    Array.from({ length: rows + 1 }, (_, at) => {
      const angle = -Math.PI / 2 + (Math.PI * at) / rows
      const c = at === 0 || at === rows ? 0 : Math.cos(angle)
      return ring(radius * c, radius * Math.sin(angle), c, Math.sin(angle))
    }),
  )
}

export function torusBands(radius: number, tube: number, segments: number): readonly Band[] {
  const steps = Math.max(meshFacts.fewestSegments, Math.round(segments / 2))
  return chain(
    Array.from({ length: steps + 1 }, (_, at) => {
      const angle = (2 * Math.PI * at) / steps
      return ring(radius + tube * Math.cos(angle), tube * Math.sin(angle), Math.cos(angle), Math.sin(angle))
    }),
  )
}

function arc(cr: number, cz: number, radius: number, from: number, arcSteps: number): readonly Band[] {
  if (radius <= 0) return []
  return chain(
    Array.from({ length: arcSteps + 1 }, (_, at) => {
      const angle = (from + (figureFacts.quarterTurn * at) / arcSteps) * radiansPer
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      return ring(cr + radius * c, cz + radius * s, c, s)
    }),
  )
}

const flat = (a: Pair, b: Pair, normal: Pair): readonly Band[] =>
  a[0] === b[0] && a[1] === b[1] ? [] : [[ring(a[0], a[1], ...normal), ring(b[0], b[1], ...normal)]]

export function cylinderBands(
  radius: number,
  height: number,
  bore: number,
  bevel: number,
  arcSteps: number = meshFacts.bevelSteps,
): readonly Band[] {
  const top = height / 2
  const inner = bore > 0 ? bevel : 0
  const outer: readonly Band[] = [
    ...flat([bore + inner, -top], [radius - bevel, -top], [0, -1]),
    ...arc(radius - bevel, -top + bevel, bevel, -figureFacts.quarterTurn, arcSteps),
    ...flat([radius, -top + bevel], [radius, top - bevel], [1, 0]),
    ...arc(radius - bevel, top - bevel, bevel, 0, arcSteps),
    ...flat([radius - bevel, top], [bore + inner, top], [0, 1]),
  ]
  if (bore <= 0) return outer
  return [
    ...outer,
    ...arc(bore + bevel, top - bevel, bevel, figureFacts.quarterTurn, arcSteps),
    ...flat([bore, top - bevel], [bore, -top + bevel], [-1, 0]),
    ...arc(bore + bevel, -top + bevel, bevel, figureFacts.halfTurn, arcSteps),
  ]
}

export function latheBands(profile: readonly Pair[]): readonly Band[] {
  const loop = simpleLoop(
    profile.map(([z, r]) => [r < figureFacts.level ? 0 : r, z]),
    "this lathe profile",
  )
  const normals = edgeNormals(loop)
  const count = loop.length
  const onAxis = (at: number) => loop[at]![0] <= 0 && loop[(at + 1) % count]![0] <= 0
  const ends = (at: number, neighbour: number): Pair => {
    const own = normals[at]!
    if (!onAxis(neighbour)) return smoothed(normals, at, neighbour)
    return Math.abs(own[1]) >= creaseCos ? [0, Math.sign(own[1])] : own
  }
  const bands: Band[] = []
  for (let at = 0; at < count; at++) {
    if (onAxis(at)) continue
    const next = (at + 1) % count
    const a = loop[at]!
    const b = loop[next]!
    bands.push([ring(a[0], a[1], ...ends(at, (at + count - 1) % count)), ring(b[0], b[1], ...ends(at, next))])
  }
  return bands
}
