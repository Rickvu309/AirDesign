import { BlockPropertyError, counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"

export type Vertex = { readonly p: Point; readonly n: Point }
export type Emit = (a: Vertex, b: Vertex, c: Vertex) => void
export type Pair = readonly [number, number]

export const meshFacts = counts({
  quadrants: 4,
  fewestSegments: 8,
  mostSegments: 128,
  roundSegments: 48,
  tubeSegments: 16,
  mostOutline: 256,
  mostHoles: 64,
  mostHolePoints: 768,
  mostPath: 256,
  mostVertices: 30_000,
  mostFaces: 60_000,
  bevelSteps: 6,
  creaseTurn: 40,
  bendStep: 12,
  mostBends: 8,
  mostTurns: 64,
  reversal: 175,
})

export const radiansPer = Math.PI / figureFacts.halfTurn
export const creaseCos = Math.cos(meshFacts.creaseTurn * radiansPer)

export function refuse(note: string): never {
  throw new BlockPropertyError("parts", `figure: ${note}`)
}

export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (a: Point, by: number): Point => [a[0] * by, a[1] * by, a[2] * by]
export const dot3 = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const length = (a: Point) => Math.hypot(a[0], a[1], a[2])
export function unit(a: Point): Point {
  const size = length(a)
  return size > 0 ? scale(a, 1 / size) : [0, 0, 1]
}

export function face(emit: Emit, a: Vertex, b: Vertex, c: Vertex) {
  const facing = dot3(cross(sub(b.p, a.p), sub(c.p, a.p)), add(add(a.n, b.n), c.n))
  if (facing < 0) emit(a, c, b)
  else emit(a, b, c)
}

export function quad(emit: Emit, a: Vertex, b: Vertex, c: Vertex, d: Vertex) {
  face(emit, a, b, c)
  face(emit, a, c, d)
}

const turnOf = (a: Pair, b: Pair) => a[0] * b[0] + a[1] * b[1]

export function edgeNormals(loop: readonly Pair[]): readonly Pair[] {
  return loop.map((from, at) => {
    const to = loop[(at + 1) % loop.length]!
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    const size = Math.hypot(dx, dy)
    return [dy / size, -dx / size]
  })
}

export function smoothed(normals: readonly Pair[], at: number, before: number): Pair {
  const a = normals[before]!
  const b = normals[at]!
  if (turnOf(a, b) < creaseCos) return b
  const sum: Pair = [a[0] + b[0], a[1] + b[1]]
  const size = Math.hypot(sum[0], sum[1])
  return [sum[0] / size, sum[1] / size]
}

const signedArea = (loop: readonly Pair[]) =>
  loop.reduce((sum, [x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length]!
    return sum + x * ny - nx * y
  }, 0) / 2

export const side = (a: Pair, b: Pair, c: Pair) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

function crosses(a: Pair, b: Pair, c: Pair, d: Pair) {
  const abc = side(a, b, c)
  const abd = side(a, b, d)
  const cda = side(c, d, a)
  const cdb = side(c, d, b)
  if (((abc > 0 && abd < 0) || (abc < 0 && abd > 0)) && ((cda > 0 && cdb < 0) || (cda < 0 && cdb > 0))) return true
  const on = (p: Pair, q: Pair, r: Pair) =>
    side(p, q, r) === 0 &&
    Math.min(p[0], q[0]) <= r[0] &&
    r[0] <= Math.max(p[0], q[0]) &&
    Math.min(p[1], q[1]) <= r[1] &&
    r[1] <= Math.max(p[1], q[1])
  return on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b)
}

export function simpleLoop(points: readonly Pair[], what: string): readonly Pair[] {
  const first = points[0]!
  const last = points[points.length - 1]!
  const loop = first[0] === last[0] && first[1] === last[1] ? points.slice(0, -1) : points
  if (loop.length < figureFacts.triple) refuse(`${what} needs at least three distinct points`)
  const count = loop.length
  for (let at = 0; at < count; at++) {
    const a = loop[at]!
    const b = loop[(at + 1) % count]!
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < figureFacts.smallest)
      refuse(`${what} has two neighbouring points closer than ${String(figureFacts.smallest)}: remove one`)
    for (let other = at + 2; other < count; other++) {
      if (at === 0 && other === count - 1) continue
      if (crosses(a, b, loop[other]!, loop[(other + 1) % count]!))
        refuse(`${what} crosses or touches itself: trace its outline once around without crossing`)
    }
    const next = loop[(at + 2) % count]!
    if (side(a, b, next) === 0 && (next[0] - b[0]) * (b[0] - a[0]) + (next[1] - b[1]) * (b[1] - a[1]) < 0)
      refuse(`${what} doubles back on itself: trace its outline once around without crossing`)
  }
  const area = signedArea(loop)
  if (Math.abs(area) < figureFacts.smallest ** 2) refuse(`${what} encloses no area`)
  return area > 0 ? loop : [...loop].reverse()
}

function reach(p: Pair, a: Pair, b: Pair) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

function apart(one: readonly Pair[], other: readonly Pair[]) {
  for (let i = 0; i < one.length; i++) {
    const a = one[i]!
    const b = one[(i + 1) % one.length]!
    for (let j = 0; j < other.length; j++) {
      const c = other[j]!
      const d = other[(j + 1) % other.length]!
      if (
        crosses(a, b, c, d) ||
        Math.min(reach(a, c, d), reach(b, c, d), reach(c, a, b), reach(d, a, b)) < figureFacts.smallest
      )
        return false
    }
  }
  return true
}

function within(p: Pair, loop: readonly Pair[]) {
  let inside = false
  for (let at = 0, before = loop.length - 1; at < loop.length; before = at++) {
    const [ax, ay] = loop[at]!
    const [bx, by] = loop[before]!
    if (ay > p[1] !== by > p[1] && p[0] < ((bx - ax) * (p[1] - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}

export function solidLoops(
  outline: readonly Pair[],
  holes: readonly (readonly Pair[])[],
): readonly (readonly Pair[])[] {
  const outer = simpleLoop(outline, "this extrude outline")
  const inner = holes.map((hole, at) => [...simpleLoop(hole, `extrude hole ${String(at + 1)}`)].reverse())
  const loops = [outer, ...inner]
  const name = (at: number) => (at === 0 ? "the outline" : `hole ${String(at)}`)
  for (let at = 1; at < loops.length; at++)
    for (let other = 0; other < at; other++)
      if (!apart(loops[at]!, loops[other]!))
        refuse(
          `extrude hole ${String(at)} touches ${name(other)}: leave at least ${String(figureFacts.smallest)} of wall between them`,
        )
  for (let at = 1; at < loops.length; at++) {
    if (!within(loops[at]![0]!, outer)) refuse(`extrude hole ${String(at)} lies outside the outline`)
    const host = loops.findIndex((loop, other) => other > 0 && other !== at && within(loops[at]![0]!, loop))
    if (host > 0) refuse(`extrude hole ${String(at)} sits inside hole ${String(host)}: holes cannot nest`)
  }
  return loops
}
