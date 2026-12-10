import { BlockPropertyError, quote } from "../../tree/index.js"
import { figureFacts as f } from "./facts.js"
import { type Point, dot } from "./camera.js"
import type { Bounds } from "./prisms.js"
import type { Ball, Pipe, RoundPart, Scene, Tone, Triple, Turned } from "./scene.js"

export type Side = { readonly nr: number; readonly na: number } | "bent"
export type Station = {
  readonly c: Point
  readonly u: Point
  readonly v: Point
  readonly a: Point
  readonly m: Point
  readonly r: number
  readonly below: Side
  readonly above: Side
  readonly sharp: boolean
  readonly s: number
  readonly corner?: number
}
export type End = "cap" | "cut" | "crease"
export type Plane = readonly [number, number, number, number]
export type Round = {
  readonly name: string
  readonly tone: Tone
  readonly part: RoundPart
  readonly stations: readonly Station[]
  readonly ends: readonly [End, End]
  readonly axis: Point
  readonly pipe: boolean
  readonly points: readonly Point[]
  readonly planes: readonly Plane[]
  readonly bounds: Bounds
}

const turn = Math.PI * 2
const radians = Math.PI / f.halfTurn
export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scaled = (a: Point, by: number): Point => [a[0] * by, a[1] * by, a[2] * by]
export const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const unit = (a: Point): Point => scaled(a, 1 / (Math.hypot(...a) || 1))
const lerp = (a: Point, b: Point, t: number): Point => add(a, scaled(sub(b, a), t))
const reflect = (x: Point, m: Point): Point => sub(x, scaled(m, 2 * dot(x, m)))

export const radialOf = (station: Station, angle: number): Point =>
  add(scaled(station.u, Math.cos(angle)), scaled(station.v, Math.sin(angle)))

export function pointOf(station: Station, angle: number): Point {
  const w = radialOf(station, angle)
  const along = dot(station.m, station.a)
  const lift = along === 1 ? 0 : (-station.r * dot(station.m, w)) / along
  return add(add(station.c, scaled(w, station.r)), scaled(station.a, lift))
}

export function normalOf(station: Station, side: Side, angle: number): Point {
  const w = radialOf(station, angle)
  if (side === "bent") return unit(sub(w, scaled(station.m, dot(w, station.m))))
  return add(scaled(w, side.nr), scaled(station.a, side.na))
}

const frames: Readonly<Record<"x" | "y" | "z", readonly [Point, Point, Point]>> = {
  x: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  y: [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
  z: [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
}

function polytope(all: readonly Station[]) {
  const count = f.around
  const stations = all.length > f.denseStations ? all.filter((_, at) => at % 2 === 0 || at === all.length - 1) : all
  const rings = stations.map((station) =>
    Array.from({ length: count }, (_, at) => pointOf(station, (at / count) * turn)),
  )
  const points = rings.flat()
  const centre = scaled(points.reduce(add, [0, 0, 0]), 1 / points.length)
  const planes: Plane[] = []
  const planeOf = (corners: readonly Point[]) => {
    for (let at = 0; at < corners.length; at += 1) {
      const [p, q, r] = [corners[at]!, corners[(at + 1) % corners.length]!, corners[(at + 2) % corners.length]!]
      const normal = cross(sub(q, p), sub(r, p))
      const size = Math.hypot(...normal)
      if (size / (1 + Math.hypot(...sub(q, p)) * Math.hypot(...sub(r, p))) <= f.level) continue
      const n = scaled(normal, 1 / size)
      const flip = dot(n, sub(centre, p)) > 0 ? -1 : 1
      planes.push([n[0] * flip, n[1] * flip, n[2] * flip, dot(n, p) * flip])
      return
    }
  }
  for (let k = 0; k + 1 < rings.length; k += 1)
    for (let at = 0; at < count; at += 1)
      planeOf([rings[k]![at]!, rings[k]![(at + 1) % count]!, rings[k + 1]![(at + 1) % count]!, rings[k + 1]![at]!])
  if (stations[0]!.r > 0) planeOf(rings[0]!)
  if (stations.at(-1)!.r > 0) planeOf(rings.at(-1)!)
  const bounds = [0, 1, 2].map((axis): readonly [number, number] => {
    let [low, high] = [Infinity, -Infinity]
    for (const point of points) [low, high] = [Math.min(low, point[axis]!), Math.max(high, point[axis]!)]
    return [low, high]
  }) as unknown as Bounds
  return { points, planes, bounds }
}

export function roundOf(
  part: RoundPart,
  name: string,
  stations: readonly Station[],
  ends: readonly [End, End],
  axis: Point,
  pipe = part.kind === "pipe",
): Round {
  return {
    name,
    tone: part.tone,
    part,
    stations,
    ends,
    axis,
    pipe,
    ...polytope(stations),
  }
}

const sideOf = (ds: number, dr: number) => {
  const length = Math.hypot(ds, dr) || 1
  return { nr: ds / length, na: -dr / length }
}
const blend = (a: { nr: number; na: number }, b: { nr: number; na: number }) => {
  const [nr, na] = [a.nr + b.nr, a.na + b.na]
  const length = Math.hypot(nr, na) || 1
  return { nr: nr / length, na: na / length }
}

function turnedRounds(part: Turned, by: Triple): readonly Round[] {
  const [a, u, v] = frames[part.axis]
  const origin = add(part.at, by)
  const knots = part.profile.filter(
    ([s], at, all) => all[at - 1]?.[0] !== s || all[at + 1]?.[0] !== s || at === 0 || at === all.length - 1,
  )
  type Segment = {
    readonly s0: number
    readonly r0: number
    readonly s1: number
    readonly r1: number
    readonly step: boolean
  }
  const segments: Segment[] = []
  for (let at = 0; at + 1 < knots.length; at += 1) {
    const [[s0, r0], [s1, r1]] = [knots[at]!, knots[at + 1]!]
    if (s1 - s0 < f.smallest) {
      if (segments.length > 0) segments[segments.length - 1] = { ...segments.at(-1)!, step: true }
      continue
    }
    segments.push({ s0, r0, s1, r1, step: false })
  }
  const cosine = Math.cos(f.smoothTurn * radians)
  const joint = (x: Segment, y: Segment) => {
    const [dx, dy] = [unit([x.s1 - x.s0, x.r1 - x.r0, 0]), unit([y.s1 - y.s0, y.r1 - y.r0, 0])]
    return dot(dx, dy) >= cosine
  }
  const slope = (segment: Segment) => (segment.r1 - segment.r0) / (segment.s1 - segment.s0)
  const runs: Segment[][] = []
  segments.forEach((segment, at) => {
    const before = segments[at - 1]
    const joins = before !== undefined && !before.step && slope(segment) <= slope(before) + f.slack
    if (joins) runs.at(-1)!.push(segment)
    else runs.push([segment])
  })
  const station = (s: number, r: number, below: Side, above: Side, sharp: boolean): Station => ({
    c: add(origin, scaled(a, s)),
    u,
    v,
    a,
    m: a,
    r,
    below,
    above,
    sharp,
    s,
  })
  let pieces = 0
  return runs.map((run, index) => {
    const first = run[0]!
    const last = run.at(-1)!
    const before = runs[index - 1]?.at(-1)
    const after = runs[index + 1]?.[0]
    const own = run.map((segment) => sideOf(segment.s1 - segment.s0, segment.r1 - segment.r0))
    const startSmooth = before !== undefined && !before.step && joint(before, first)
    const endSmooth = after !== undefined && !last.step && joint(last, after)
    const outside = (segment: Segment | undefined) =>
      segment === undefined ? undefined : sideOf(segment.s1 - segment.s0, segment.r1 - segment.r0)
    const startSide = startSmooth ? blend(outside(before)!, own[0]!) : own[0]!
    const endSide = endSmooth ? blend(own.at(-1)!, outside(after)!) : own.at(-1)!
    const stations: Station[] = [station(first.s0, first.r0, startSide, startSide, false)]
    run.forEach((segment, at) => {
      const next = run[at + 1]
      if (next === undefined) return
      const smooth = joint(segment, next)
      const shared = blend(own[at]!, own[at + 1]!)
      stations.push(
        station(segment.s1, segment.r1, smooth ? shared : own[at]!, smooth ? shared : own[at + 1]!, !smooth),
      )
    })
    stations.push(station(last.s1, last.r1, endSide, endSide, false))
    const endOf = (neighbour: Segment | undefined, smooth: boolean, step: boolean): End =>
      neighbour === undefined || step ? "cap" : smooth ? "cut" : "crease"
    pieces += 1
    return roundOf(
      part,
      pieces === 1 ? part.name : `${part.name} piece ${String(pieces)}`,
      stations,
      [endOf(before, startSmooth, before?.step ?? false), endOf(after, endSmooth, last.step)],
      a,
    )
  })
}

function ballRounds(part: Ball, by: Triple): readonly Round[] {
  const [a, u, v] = frames.z
  const centre = add(part.at, by)
  const count = f.ballStations
  const stations = Array.from({ length: count + 1 }, (_, at): Station => {
    const angle = (Math.PI * at) / count
    const side = { nr: Math.sin(angle), na: -Math.cos(angle) }
    const s = -part.radius * Math.cos(angle)
    return {
      c: add(centre, [0, 0, s]),
      u,
      v,
      a,
      m: a,
      r: part.radius * Math.sin(angle),
      below: side,
      above: side,
      sharp: false,
      s,
    }
  })
  return [roundOf(part, part.name, stations, ["cap", "cap"], a)]
}

const refuse = (note: string): never => {
  throw new BlockPropertyError("parts", `figure: ${note}`)
}

function centreLine(part: Pipe, by: Triple) {
  const points = part.points.map((point) => add(point, by))
  const out: Point[] = [points[0]!]
  const arcs: boolean[] = []
  const corners: (number | undefined)[] = [undefined]
  const most = f.bendTurn * radians
  for (let at = 1; at + 1 < points.length; at += 1) {
    const [before, here, after] = [points[at - 1]!, points[at]!, points[at + 1]!]
    const into = unit(sub(here, before))
    const outOf = unit(sub(after, here))
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(into, outOf))))
    if (angle > f.backTurn * radians)
      refuse(`${quote(part.name)} turns back on itself at point ${String(at + 1)}: route it round with two bends`)
    if (angle < f.level) {
      corners[out.length] = undefined
      out.push(here)
      continue
    }
    const half = Math.tan(angle / 2)
    const room = (leg: number, shared: boolean) => (shared ? leg / 2 : leg) / half
    const legIn = Math.hypot(...sub(here, before))
    const legOut = Math.hypot(...sub(after, here))
    const radius = Math.min(part.bend, room(legIn, at > 1), room(legOut, at + 2 < points.length))
    if (radius / part.radius < f.tightest - f.slack)
      refuse(
        `${quote(part.name)} has no room to bend at point ${String(at + 1)}: lengthen its legs there, lower its bend or turn it less`,
      )
    const cut = radius * half
    const start = sub(here, scaled(into, cut))
    const centre = add(start, scaled(unit(sub(outOf, scaled(into, dot(into, outOf)))), radius))
    const steps = Math.max(1, Math.ceil(angle / most - f.level))
    const [x, y] = [unit(sub(start, centre)), into]
    const piece = angle / steps
    const reach = radius / Math.cos(piece / 2)
    for (let step = 0; step < steps; step += 1) {
      const phi = piece * (step + f.half)
      arcs[out.length] = step > 0
      corners[out.length] = at
      out.push(add(centre, scaled(add(scaled(x, Math.cos(phi)), scaled(y, Math.sin(phi))), reach)))
    }
  }
  out.push(points.at(-1)!)
  const kept = out.flatMap((point, at) => (at === 0 || Math.hypot(...sub(point, out[at - 1]!)) > f.slack ? [at] : []))
  return {
    line: kept.map((at) => out[at]!),
    arcs: kept.slice(1).map((at) => arcs[at] === true),
    corners: kept.map((at) => corners[at]),
  }
}

const reachOf = (station: Station) => {
  const along = dot(station.m, station.a)
  return (station.r * Math.sqrt(Math.max(0, 1 - along * along))) / along
}

function pipeRounds(part: Pipe, by: Triple): readonly Round[] {
  const { line, arcs, corners } = centreLine(part, by)
  const axes = line.slice(1).map((point, at) => unit(sub(point, line[at]!)))
  const lengths = line.slice(1).map((point, at) => Math.hypot(...sub(point, line[at]!)))
  const total = lengths.reduce((sum, each) => sum + each, 0)
  const first = axes[0]!
  const helper: Point = Math.abs(first[2]) > f.steep ? [1, 0, 0] : [0, 0, 1]
  let u = unit(cross(helper, first))
  let v = cross(first, u)
  const stations: Station[] = []
  let walked = 0
  line.forEach((c, at) => {
    const into = axes[at - 1]
    const outOf = axes[at]
    const a = outOf ?? into!
    const m = into === undefined || outOf === undefined ? a : unit(add(into, outOf))
    if (into !== undefined && outOf !== undefined) [u, v] = [reflect(u, m), reflect(v, m)]
    const corner = corners[at]
    stations.push({
      c,
      u,
      v,
      a,
      m,
      r: part.radius,
      below: "bent",
      above: "bent",
      sharp: false,
      s: walked,
      ...(corner === undefined ? {} : { corner }),
    })
    walked += lengths[at] ?? 0
  })
  const gaps = part.collars.map(({ at, length }, index) => {
    const [from, to] = [at * total - length / 2, at * total + length / 2]
    if (from < -f.slack || to > total + f.slack)
      refuse(
        `collar ${String(index + 1)} of ${quote(part.name)} runs past the end of the pipe: move its at inward or shorten it`,
      )
    const chunk = stations.findIndex(
      (station, k) =>
        k + 1 < stations.length &&
        station.s + reachOf(station) <= from + f.slack &&
        stations[k + 1]!.s - reachOf(stations[k + 1]!) >= to - f.slack,
    )
    if (chunk < 0 || arcs[chunk] === true)
      refuse(`collar ${String(index + 1)} of ${quote(part.name)} sits on a bend: put it on a straight leg`)
    return { from: Math.max(0, from), to: Math.min(total, to), chunk, index }
  })
  const sorted = [...gaps].sort((x, y) => x.from - y.from)
  sorted.forEach((gap, at) => {
    const next = sorted[at + 1]
    if (next !== undefined && next.from < gap.to - f.slack)
      refuse(
        `collars ${String(gap.index + 1)} and ${String(next.index + 1)} of ${quote(part.name)} overlap: move them apart`,
      )
  })
  const across = (k: number, s: number): Station => {
    const [low, high] = [stations[k]!, stations[k + 1]!]
    const share = (s - low.s) / (high.s - low.s)
    const { corner: _corner, ...plain } = low
    return { ...plain, c: lerp(low.c, high.c, share), m: low.a, s }
  }
  type Chunk = { readonly low: Station; readonly high: Station; readonly ends: [End, End] }
  const chunks: Chunk[] = []
  for (let k = 0; k + 1 < stations.length; k += 1) {
    let low = stations[k]!
    let lowEnd: End = k === 0 ? "cap" : "cut"
    for (const gap of sorted.filter((each) => each.chunk === k)) {
      if (gap.from > low.s + f.slack) chunks.push({ low, high: across(k, gap.from), ends: [lowEnd, "cap"] })
      low = across(k, gap.to)
      lowEnd = "cap"
    }
    const high = stations[k + 1]!
    const highEnd: End = k + 2 === stations.length ? "cap" : "cut"
    if (high.s > low.s + f.slack) chunks.push({ low, high, ends: [lowEnd, highEnd] })
    else if (chunks.length > 0 && highEnd === "cap") chunks[chunks.length - 1]!.ends[1] = "cap"
  }
  const pieces = chunks.map((chunk, at) =>
    roundOf(
      part,
      at === 0 ? part.name : `${part.name} piece ${String(at + 1)}`,
      [chunk.low, chunk.high],
      chunk.ends,
      chunk.low.a,
    ),
  )
  const collars = gaps.map((gap) => {
    const base = stations[gap.chunk]!
    const collar = part.collars[gap.index]!
    const side = { nr: 1, na: 0 }
    const ring = (s: number): Station => ({ ...across(gap.chunk, s), r: collar.radius, below: side, above: side })
    return roundOf(
      part,
      `${part.name} collar ${String(gap.index + 1)}`,
      [ring(gap.from), ring(gap.to)],
      ["cap", "cap"],
      base.a,
      false,
    )
  })
  return [...pieces, ...collars]
}

export function roundsOf(
  scene: Scene,
  offset: (group: string | undefined) => Triple,
  most: number,
): readonly Round[] | undefined {
  const out: Round[] = []
  for (const part of scene.parts) {
    if (part.kind === "turned") out.push(...turnedRounds(part, offset(part.group)))
    else if (part.kind === "ball") out.push(...ballRounds(part, offset(part.group)))
    else if (part.kind === "pipe") out.push(...pipeRounds(part, offset(part.group)))
    if (out.length > most) return undefined
  }
  return out
}

export function cuttable(piece: Round): readonly [number, number] {
  const count = f.around
  const along = (station: Station) =>
    Array.from({ length: count }, (_, at) => dot(pointOf(station, (at / count) * turn), piece.axis))
  return [Math.max(...along(piece.stations[0]!)), Math.min(...along(piece.stations.at(-1)!))]
}

export function splitRound(piece: Round, at: number, name: string): readonly [Round, Round] {
  const { stations } = piece
  const position = (station: Station) => dot(station.c, piece.axis)
  const k = Math.max(
    0,
    stations.findIndex((_, index) => index + 1 < stations.length && position(stations[index + 1]!) >= at),
  )
  const [low, high] = [stations[k]!, stations[k + 1]!]
  const share = (at - position(low)) / (position(high) - position(low) || 1)
  const sideAt = (x: Side, y: Side): Side =>
    x === "bent" || y === "bent"
      ? "bent"
      : blend({ nr: x.nr * (1 - share), na: x.na * (1 - share) }, { nr: y.nr * share, na: y.na * share })
  const side = sideAt(low.above, high.below)
  const middle: Station = {
    c: lerp(low.c, high.c, share),
    u: low.u,
    v: low.v,
    a: low.a,
    m: low.a,
    r: low.r + (high.r - low.r) * share,
    below: side,
    above: side,
    sharp: false,
    s: low.s + (high.s - low.s) * share,
    ...(low.corner !== undefined && low.corner === high.corner ? { corner: low.corner } : {}),
  }
  return [
    roundOf(
      piece.part,
      piece.name,
      [...stations.slice(0, k + 1), middle],
      [piece.ends[0], "cut"],
      piece.axis,
      piece.pipe,
    ),
    roundOf(piece.part, name, [middle, ...stations.slice(k + 1)], ["cut", piece.ends[1]], piece.axis, piece.pipe),
  ]
}
