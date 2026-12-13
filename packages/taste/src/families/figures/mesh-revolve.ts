import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import {
  type Emit,
  type Pair,
  type Vertex,
  creaseCos,
  edgeNormals,
  face,
  meshFacts,
  quad,
  radiansPer,
  simpleLoop,
  smoothed,
} from "./mesh-math.js"

export type Ring = { readonly r: number; readonly z: number; readonly nr: number; readonly nz: number }
export type Band = readonly [Ring, Ring]

const ring = (r: number, z: number, nr: number, nz: number): Ring => ({ r, z, nr, nz })

export function revolve(bands: readonly Band[], segments: number, emit: Emit) {
  const turn = (2 * Math.PI) / segments
  const cosines = Array.from({ length: segments + 1 }, (_, at) => Math.cos(at * turn))
  const sines = Array.from({ length: segments + 1 }, (_, at) => Math.sin(at * turn))
  const at = ({ r, z, nr, nz }: Ring, c: number, s: number): Vertex => ({
    p: [r * c, r * s, z] as Point,
    n: [nr * c, nr * s, nz] as Point,
  })
  for (const [a, b] of bands) {
    const onAxisA = a.r <= 0
    const onAxisB = b.r <= 0
    if (onAxisA && onAxisB) continue
    for (let step = 0; step < segments; step++) {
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

function arc(cr: number, cz: number, radius: number, from: number): readonly Band[] {
  if (radius <= 0) return []
  return chain(
    Array.from({ length: meshFacts.bevelSteps + 1 }, (_, at) => {
      const angle = (from + (figureFacts.quarterTurn * at) / meshFacts.bevelSteps) * radiansPer
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      return ring(cr + radius * c, cz + radius * s, c, s)
    }),
  )
}

const flat = (a: Pair, b: Pair, normal: Pair): readonly Band[] =>
  a[0] === b[0] && a[1] === b[1] ? [] : [[ring(a[0], a[1], ...normal), ring(b[0], b[1], ...normal)]]

export function cylinderBands(radius: number, height: number, bore: number, bevel: number): readonly Band[] {
  const top = height / 2
  const inner = bore > 0 ? bevel : 0
  const outer: readonly Band[] = [
    ...flat([bore + inner, -top], [radius - bevel, -top], [0, -1]),
    ...arc(radius - bevel, -top + bevel, bevel, -figureFacts.quarterTurn),
    ...flat([radius, -top + bevel], [radius, top - bevel], [1, 0]),
    ...arc(radius - bevel, top - bevel, bevel, 0),
    ...flat([radius - bevel, top], [bore + inner, top], [0, 1]),
  ]
  if (bore <= 0) return outer
  return [
    ...outer,
    ...arc(bore + bevel, top - bevel, bevel, figureFacts.quarterTurn),
    ...flat([bore, top - bevel], [bore, -top + bevel], [-1, 0]),
    ...arc(bore + bevel, -top + bevel, bevel, figureFacts.halfTurn),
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
