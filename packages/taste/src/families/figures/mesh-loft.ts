import { steadySlopes } from "@airdesign/doom"

import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { triangleRoom } from "./mesh-default-edge.js"
import { type Emit, type Vertex, cross, meshFacts, radiansPer, refuse, sub, unit } from "./mesh-math.js"

const loftFacts = counts({
  fewestSections: 2,
  mostSections: 64,
  basicFields: 3,
  offsetFields: 5,
  twistFields: 6,
  roundPower: 2,
  mostPower: 8,
  smoothTriangles: 40_000,
  thirds: 3,
})

type Section = {
  readonly z: number
  readonly rx: number
  readonly ry: number
  readonly cx: number
  readonly cy: number
  readonly twist: number
}

const fieldCounts: readonly number[] = [loftFacts.basicFields, loftFacts.offsetFields, loftFacts.twistFields]

function sectionsOf(shape: Readonly<Record<string, unknown>>): readonly Section[] {
  const given = shape.sections
  if (!Array.isArray(given) || given.length < loftFacts.fewestSections || given.length > loftFacts.mostSections)
    refuse(
      `a loft needs sections as a list of ${String(loftFacts.fewestSections)} to ${String(loftFacts.mostSections)} entries`,
    )
  const sections = given.map((entry: unknown, at): Section => {
    const which = `loft section ${String(at + 1)}`
    if (!Array.isArray(entry) || !fieldCounts.includes(entry.length))
      refuse(`give ${which} as [z, rx, ry], [z, rx, ry, cx, cy] or [z, rx, ry, cx, cy, twistDegrees]`)
    const values = entry.map((value: unknown) => {
      if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > figureFacts.reach)
        refuse(`give each number of ${which} from -${String(figureFacts.reach)} to ${String(figureFacts.reach)}`)
      return value
    })
    const [z, rx, ry, cx = 0, cy = 0, twist = 0] = values as [number, number, number, number?, number?, number?]
    if (rx < figureFacts.smallest || ry < figureFacts.smallest)
      refuse(`${which} needs rx and ry of at least ${String(figureFacts.smallest)}`)
    return { z, rx, ry, cx, cy, twist }
  })
  for (let at = 1; at < sections.length; at++) {
    const before = sections[at - 1]!
    const after = sections[at]!
    if (after.z - before.z < figureFacts.smallest)
      refuse(
        `loft sections need z rising by at least ${String(figureFacts.smallest)} each, but section ${String(at + 1)} does not`,
      )
    if (Math.abs(after.twist - before.twist) > figureFacts.quarterTurn)
      refuse(
        `loft sections ${String(at)} and ${String(at + 1)} twist apart by more than ${String(figureFacts.quarterTurn)} degrees: add a section between them`,
      )
  }
  return sections
}

function powerOf(shape: Readonly<Record<string, unknown>>): number {
  const value = shape.power
  if (value === undefined) return loftFacts.roundPower
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < loftFacts.roundPower ||
    value > loftFacts.mostPower
  )
    refuse(
      `a loft needs power as a number from ${String(loftFacts.roundPower)} (ellipse) to ${String(loftFacts.mostPower)} (near box)`,
    )
  return value
}

const blend = (a: Section, b: Section, t: number): Section => ({
  z: a.z + (b.z - a.z) * t,
  rx: a.rx + (b.rx - a.rx) * t,
  ry: a.ry + (b.ry - a.ry) * t,
  cx: a.cx + (b.cx - a.cx) * t,
  cy: a.cy + (b.cy - a.cy) * t,
  twist: a.twist + (b.twist - a.twist) * t,
})

function stations(sections: readonly Section[]): readonly Section[] {
  const out: Section[] = [sections[0]!]
  for (let at = 1; at < sections.length; at++) {
    const a = sections[at - 1]!
    const b = sections[at]!
    const steps = Math.max(1, Math.ceil(Math.abs(b.twist - a.twist) / meshFacts.bendStep))
    for (let step = 1; step < steps; step++) out.push(blend(a, b, step / steps))
    out.push(b)
  }
  return out
}

const between = (from: number, to: number, t: number) => from + (to - from) * t
const measures = ["z", "rx", "ry", "cx", "cy", "twist"] as const

function bendOf(leaving: readonly number[], along: readonly number[], arriving: readonly number[]) {
  const angle = (a: readonly number[], b: readonly number[]) => {
    const dot = a.reduce((sum, value, at) => sum + value * b[at]!, 0)
    const sizes = Math.hypot(...a) * Math.hypot(...b)
    return sizes === 0 ? 0 : Math.acos(Math.min(1, Math.max(-1, dot / sizes)))
  }
  return angle(leaving, along) + angle(along, arriving)
}

function smoothed(sections: readonly Section[], segments: number, room: number): readonly Section[] {
  const rows = sections.map((section) => measures.map((key) => section[key]))
  const gaps = rows.slice(1).map((row, at) => Math.hypot(...row.map((value, key) => value - rows[at]![key]!)))
  const reached = gaps.reduce<number[]>((sums, gap) => [...sums, sums.at(-1)! + gap], [0])
  const tracks = measures.map((_, key) => steadySlopes(rows.map((row, at) => ({ x: reached[at]!, y: row[key]! }))))
  const slopesAt = (at: number) => tracks.map((slopes) => slopes[at]!)
  const bends = gaps.map((gap, at) => {
    const along = rows[at + 1]!.map((value, key) => (value - rows[at]![key]!) / gap)
    return Math.sqrt(gap * bendOf(slopesAt(at), along, slopesAt(at + 1)))
  })
  const bent = bends.reduce((sum, bend) => sum + bend, 0)
  const rings = Math.min(loftFacts.smoothTriangles, room / loftFacts.thirds) / (2 * segments)
  return sections.flatMap((section, at) => {
    const gap = gaps[at]
    if (gap === undefined) return [section]
    const steps = bent === 0 ? 1 : Math.max(1, Math.round((rings * bends[at]!) / bent))
    const curves = tracks.map((slopes, key) => {
      const [from, to] = [rows[at]![key]!, rows[at + 1]![key]!]
      const leaving = from + (gap * slopes[at]!) / loftFacts.thirds
      const arriving = to - (gap * slopes[at + 1]!) / loftFacts.thirds
      return (t: number) => {
        const middle = between(leaving, arriving, t)
        const early = between(between(from, leaving, t), middle, t)
        return between(early, between(middle, between(arriving, to, t), t), t)
      }
    })
    const inside = Array.from({ length: steps - 1 }, (_, step): Section => {
      const [z, rx, ry, cx, cy, twist] = curves.map((curve) => curve((step + 1) / steps)) as [
        number,
        number,
        number,
        number,
        number,
        number,
      ]
      return { z, rx, ry, cx, cy, twist }
    })
    return [section, ...inside]
  })
}

const settled = (value: number) => (Math.abs(value) < Number.EPSILON ? 0 : value)

function ring(section: Section, curves: readonly (readonly [number, number])[]): readonly Point[] {
  const cos = Math.cos(section.twist * radiansPer)
  const sin = Math.sin(section.twist * radiansPer)
  return curves.map(([u, v]) => {
    const x = section.rx * u
    const y = section.ry * v
    return [section.cx + x * cos - y * sin, section.cy + x * sin + y * cos, section.z]
  })
}

const rate = (a: Section, b: Section): Section => {
  const rise = b.z - a.z
  return {
    z: 1,
    rx: (b.rx - a.rx) / rise,
    ry: (b.ry - a.ry) / rise,
    cx: (b.cx - a.cx) / rise,
    cy: (b.cy - a.cy) / rise,
    twist: ((b.twist - a.twist) / rise) * radiansPer,
  }
}

function tangent(section: Section, slope: Section, [u, v]: readonly [number, number]): Point {
  const cos = Math.cos(section.twist * radiansPer)
  const sin = Math.sin(section.twist * radiansPer)
  const x = section.rx * u
  const y = section.ry * v
  const dx = slope.rx * u
  const dy = slope.ry * v
  return [
    slope.cx + dx * cos - dy * sin - (x * sin + y * cos) * slope.twist,
    slope.cy + dx * sin + dy * cos + (x * cos - y * sin) * slope.twist,
    1,
  ]
}

const shorter = (a: Point, b: Point, c: Point, d: Point) => Math.hypot(...sub(c, a)) <= Math.hypot(...sub(d, b))

export function loft(shape: Readonly<Record<string, unknown>>, segments: number, emit: Emit) {
  if (shape.smooth !== undefined && typeof shape.smooth !== "boolean") refuse("loft smooth is true or false")
  const sections = sectionsOf(shape)
  const given = shape.smooth === true ? smoothed(sections, segments, triangleRoom()) : sections
  const power = powerOf(shape)
  const round = power === loftFacts.roundPower && given.every((section) => section.rx === section.ry)
  const triangles = 2 * segments * stations(given).length
  if (triangles > meshFacts.mostFaces)
    refuse(
      `this loft makes ${String(triangles)} triangles, more than ${String(meshFacts.mostFaces)}: use fewer segments, fewer sections or less twist`,
    )
  const along = stations(round ? given.map((section) => ({ ...section, twist: 0 })) : given)
  const bend = 2 / power
  const curves = Array.from({ length: segments }, (_, step) => {
    const turn = (2 * Math.PI * step) / segments
    const c = settled(Math.cos(turn))
    const s = settled(Math.sin(turn))
    return [Math.sign(c) * Math.abs(c) ** bend, Math.sign(s) * Math.abs(s) ** bend] as const
  })
  const rings = along.map((section) => ring(section, curves))
  const last = rings.length - 1
  const slopes = along.map((section, at) => {
    const own = [
      at > 0 ? rate(along[at - 1]!, section) : undefined,
      at < last ? rate(section, along[at + 1]!) : undefined,
    ]
    const both = own.filter((slope) => slope !== undefined)
    const mean = (pick: (slope: Section) => number) => both.reduce((sum, slope) => sum + pick(slope), 0) / both.length
    return {
      ...section,
      rx: mean((s) => s.rx),
      ry: mean((s) => s.ry),
      cx: mean((s) => s.cx),
      cy: mean((s) => s.cy),
      twist: mean((s) => s.twist),
    }
  })
  const sides = rings.map((points, at) =>
    points.map((p, step): Vertex => {
      const around = sub(points[(step + 1) % segments]!, points[(step + segments - 1) % segments]!)
      return { p, n: unit(cross(around, tangent(along[at]!, slopes[at]!, curves[step]!))) }
    }),
  )
  for (let at = 0; at < last; at++)
    for (let step = 0; step < segments; step++) {
      const next = (step + 1) % segments
      const a = sides[at]![step]!
      const b = sides[at]![next]!
      const c = sides[at + 1]![next]!
      const d = sides[at + 1]![step]!
      if (shorter(a.p, b.p, c.p, d.p)) {
        emit(a, b, c)
        emit(a, c, d)
      } else {
        emit(a, b, d)
        emit(b, c, d)
      }
    }
  for (const [at, nz] of [
    [0, -1],
    [last, 1],
  ] as const) {
    const n: Point = [0, 0, nz]
    const section = along[at]!
    const centre: Vertex = { p: [section.cx, section.cy, section.z], n }
    const points = rings[at]!
    for (let step = 0; step < segments; step++) {
      const here: Vertex = { p: points[step]!, n }
      const there: Vertex = { p: points[(step + 1) % segments]!, n }
      if (nz < 0) emit(centre, there, here)
      else emit(centre, here, there)
    }
  }
}
