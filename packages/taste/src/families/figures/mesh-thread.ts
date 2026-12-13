import { counts } from "../../tree/index.js"
import { figureFacts } from "./facts.js"
import { type Emit, type Vertex, quad, refuse, unit } from "./mesh-math.js"
import {
  type Shape,
  amount,
  around,
  choice,
  circle,
  flag,
  flat,
  machineFacts,
  mirrored,
  ring,
  segmentsOf,
  wall,
  zip,
} from "./mesh-machine-kit.js"

export const metric: Readonly<Record<string, number>> = counts({
  M3: 0.5,
  M4: 0.7,
  M5: 0.8,
  M6: 1,
  M8: 1.25,
  M10: 1.5,
  M12: 1.75,
  M14: 2,
  M16: 2,
  M20: 2.5,
  M24: 3,
})

export const threadFacts = counts({
  segments: 32,
  depth: 0.54127,
  probe: 0.25,
  quad: 4,
  finest: 0.1,
  crest: 1 / 8,
  fall: 7 / 16,
  root: 11 / 16,
  outside: 1.5,
  mostTurns: 400,
})

const corners = [0, threadFacts.crest, threadFacts.fall, threadFacts.root] as const

export function threadRadius(along: number, pitch: number, major: number, internal: boolean): number {
  const u = along / pitch - Math.floor(along / pitch)
  const outer = major / 2 - (internal ? 0 : machineFacts.clearance * pitch)
  const inner = outer - threadFacts.depth * pitch
  if (u <= threadFacts.crest) return outer
  if (u <= threadFacts.fall)
    return outer - ((u - threadFacts.crest) / (threadFacts.fall - threadFacts.crest)) * (outer - inner)
  if (u <= threadFacts.root) return inner
  return inner + ((u - threadFacts.root) / (1 - threadFacts.root)) * (outer - inner)
}

type Helical = {
  readonly pitch: number
  readonly major: number
  readonly phase?: number
  readonly internal: boolean
  readonly from: number
  readonly to: number
  readonly ends: readonly [number, number]
  readonly segments: number
}

export function helical({ pitch, major, internal, from, to, ends, segments, phase = 0 }: Helical, emit: Emit) {
  if ((to - from) / pitch > threadFacts.mostTurns)
    refuse(`a thread can have at most ${String(threadFacts.mostTurns)} turns: shorten it or use a coarser pitch`)
  const rows: number[] = []
  for (let turn = Math.floor(from / pitch + phase) - 1; turn <= Math.ceil(to / pitch + phase) + 1; turn++)
    for (const corner of corners) rows.push(turn + corner)
  const sign = internal ? -1 : 1
  const point = (column: number, row: number, slope: number): Vertex & { readonly held: boolean } => {
    const angle = (2 * Math.PI * column) / segments
    const height = pitch * (column / segments + row - phase)
    const radius = threadRadius(pitch * row, pitch, major, internal)
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const lead = (pitch * slope) / (2 * Math.PI)
    const n = unit([
      sign * (pitch * radius * c - lead * s),
      sign * (pitch * radius * s + lead * c),
      -sign * radius * slope,
    ])
    if (height <= from) return { p: around(ends[0], angle, from), n, held: true }
    if (height >= to) return { p: around(ends[1], angle, to), n, held: true }
    return { p: [radius * c, radius * s, height], n, held: false }
  }
  for (let at = 0; at + 1 < rows.length; at++) {
    const low = rows[at]!
    const high = rows[at + 1]!
    const middle = (low + high) / 2
    const slope =
      (threadRadius(pitch * (middle + (high - low) * threadFacts.probe), pitch, major, internal) -
        threadRadius(pitch * (middle - (high - low) * threadFacts.probe), pitch, major, internal)) /
      ((high - low) / 2)
    for (let column = 0; column < segments; column++) {
      const a = point(column, low, slope)
      const b = point(column + 1, low, slope)
      const c = point(column + 1, high, slope)
      const d = point(column, high, slope)
      const held = [a, b, c, d].filter((v) => v.held).length
      if (held === threadFacts.quad) continue
      if (held === 0) quad(emit, a, b, c, d)
      else {
        flat(emit, a, b, c)
        flat(emit, a, c, d)
      }
    }
  }
}

function threadOf(shape: Shape): { readonly pitch: number; readonly major: number } {
  if (shape.size !== undefined) {
    if (shape.pitch !== undefined || shape.diameter !== undefined)
      refuse(`a ${String(shape.kind)} takes size or diameter and pitch, not both`)
    const pitch = typeof shape.size === "string" && Object.hasOwn(metric, shape.size) ? metric[shape.size] : undefined
    if (pitch === undefined) refuse(`a ${String(shape.kind)} size is one of ${Object.keys(metric).join(", ")}`)
    return { pitch, major: Number((shape.size as string).slice(1)) }
  }
  const major = amount(shape, "diameter", threadFacts.finest, figureFacts.reach)
  const pitch = amount(shape, "pitch", threadFacts.finest, major / 2)
  return { pitch, major }
}

export function thread(shape: Shape, emit: Emit) {
  const { pitch, major } = threadOf(shape)
  const length = amount(shape, "length", pitch, figureFacts.reach)
  const internal = flag(shape, "internal", false)
  const segments = segmentsOf(shape, threadFacts.segments)
  const draw = choice(shape, "hand", ["right", "left"], "right") === "left" ? mirrored(emit) : emit
  const outer = threadRadius(0, pitch, major, internal)
  const inner = outer - threadFacts.depth * pitch
  if (!internal) {
    if (shape.outside !== undefined) refuse("a thread takes outside only when internal is true")
    helical({ pitch, major, internal, from: 0, to: length, ends: [inner, inner], segments }, draw)
    zip(circle(inner, 0, segments), [[0, 0, 0]], false, draw)
    zip(circle(inner, length, segments), [[0, 0, length]], true, draw)
    return
  }
  const outside = amount(shape, "outside", outer + pitch, figureFacts.reach, (major * threadFacts.outside) / 2)
  helical({ pitch, major, internal, from: 0, to: length, ends: [outer, outer], segments }, draw)
  wall(ring(outside, 0, segments * 2, false), ring(outside, length, segments * 2, false), draw)
  zip(circle(outside, 0, segments * 2), circle(outer, 0, segments), false, draw)
  zip(circle(outside, length, segments * 2), circle(outer, length, segments), true, draw)
}
