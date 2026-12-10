import { quote } from "../../tree/index.js"
import { figureFacts as f } from "./facts.js"
import { type Flat, type Point, type View, dot, project, toward, viewOf } from "./camera.js"
import type { Camera } from "./camera.js"
import type { Bounds } from "./prisms.js"
import { exact, fail, listed } from "./scene-read.js"
import type { Part, Scene, Tone, Triple } from "./scene.js"

export type Motion = "move" | "turn" | "through"
export type Way = { readonly axis: 0 | 1 | 2 | "along"; readonly sign: -1 | 0 | 1 }
export type Arrow = {
  readonly name: string
  readonly kind: "arrow"
  readonly tone: Tone
  readonly on: string
  readonly group?: string
  readonly motion: Motion
  readonly way: Way
}
export type Host = { readonly bounds: Bounds; readonly route?: readonly Point[] }
export type ArrowShape = { readonly outline: readonly Flat[]; readonly tips: readonly Flat[]; readonly middle: Flat }

const motions = ["move", "turn", "through"] as const
const axisWays = ["+x", "-x", "x", "+y", "-y", "y", "+z", "-z", "z"] as const
const pipeWays = ["forward", "back"] as const
const arrowKeys = ["name", "kind", "tone", "on", "group", ...motions]

function wayOf(value: string): Way {
  if (value === "forward" || value === "back") return { axis: "along", sign: value === "forward" ? 1 : -1 }
  const axis = "xyz".indexOf(value.at(-1)!) as 0 | 1 | 2
  return { axis, sign: value.startsWith("+") ? 1 : value.startsWith("-") ? -1 : 0 }
}

export function readArrow(
  raw: Readonly<Record<string, unknown>>,
  label: string,
  read: { readonly name: string; readonly tone: Tone },
  hosts: ReadonlyMap<string, Part>,
): Arrow {
  exact(raw, "parts", arrowKeys, `${label} is an arrow, which takes ${listed(arrowKeys)}`)
  const given = motions.filter((motion) => raw[motion] !== undefined)
  if (given.length !== 1) return fail("parts", `${label} is an arrow: give it exactly one of move, turn or through`)
  const motion = given[0]!
  const host = typeof raw.on === "string" ? hosts.get(raw.on) : undefined
  if (host === undefined || "on" in host)
    return fail(
      "parts",
      `${label} sits on ${quote(String(raw.on))}, but no part has that name: on names the part that moves`,
    )
  const piped = host.kind === "pipe" && motion === "move"
  const ways: readonly string[] = piped ? pipeWays : axisWays
  const value = raw[motion]
  if (typeof value !== "string" || !ways.includes(value))
    return fail(
      "parts",
      `${label} ${motion} is ${listed(ways.map((each) => `${quote(each)}`))}${piped ? ", along the pipe's points" : ": the axis it moves along or turns round, + or - for one way, no sign for both"}`,
    )
  if (raw.group !== undefined && raw.group !== host.group)
    return fail("parts", `${label} moves with ${quote(host.name)}: leave its group out`)
  return {
    name: read.name,
    kind: "arrow",
    tone: read.tone,
    on: host.name,
    ...(host.group === undefined ? {} : { group: host.group }),
    motion,
    way: wayOf(value),
  }
}

const unitAxis = (axis: 0 | 1 | 2): Point => [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0]
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: Point, by: number): Point => [a[0] * by, a[1] * by, a[2] * by]
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: Point): Point => scale(a, 1 / (Math.hypot(...a) || 1))
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

type Spine = { readonly points: readonly Point[]; readonly normal: Point; readonly heads: readonly (0 | 1)[] }

const headsOf = (sign: -1 | 0 | 1): readonly (0 | 1)[] => (sign === 0 ? [0, 1] : [1])
const oriented = (points: readonly Point[], sign: -1 | 0 | 1) => (sign < 0 ? [...points].reverse() : points)

function spineOf(arrow: Arrow, host: Host, span: number, view: View): Spine {
  const facing = toward(view)
  const centre = host.bounds.map(([low, high]) => (low + high) / 2) as unknown as Point
  const size = host.bounds.map(([low, high]) => high - low)
  const gap = span * f.arrowStandoff
  const { axis, sign } = arrow.way
  if (axis === "along") {
    const route = sign > 0 ? host.route! : [...host.route!].reverse()
    return { points: alongRoute(route), normal: facing, heads: [1] }
  }
  const a = unitAxis(axis)
  const others = ([0, 1, 2] as const).filter((each) => each !== axis)
  if (arrow.motion === "turn") {
    const [u, v] = [unitAxis(others[0]!), unitAxis(others[1]!)]
    const [uu, vv] = dot(cross(u, v), a) > 0 ? [u, v] : [v, u]
    const end = dot(a, facing) >= 0 ? 1 : -1
    const c = add(centre, scale(a, end * (size[axis]! / 2 + gap)))
    const radius = Math.max(size[others[0]!]!, size[others[1]!]!) / 2 + gap
    const back = [-dot(facing, uu), -dot(facing, vv)]
    const away = Math.atan2(back[1]!, back[0]!)
    const open = (f.arrowOpen * Math.PI) / f.halfTurn
    const steps = f.arcSamples
    const points = Array.from({ length: steps + 1 }, (_, at) => {
      const angle = away + open / 2 + ((2 * Math.PI - open) * at) / steps
      return add(c, add(scale(uu, radius * Math.cos(angle)), scale(vv, radius * Math.sin(angle))))
    })
    return { points: oriented(points, sign), normal: a, heads: headsOf(sign) }
  }
  if (arrow.motion === "through") {
    const across = others.reduce((best, each) => (Math.abs(facing[each]!) > Math.abs(facing[best]!) ? each : best))
    const reach = size[axis]! / 2 + gap * 2
    const ends = [add(centre, scale(a, -reach)), add(centre, scale(a, reach))]
    return { points: oriented(ends, sign), normal: unitAxis(across), heads: [1] }
  }
  const side = others
    .flatMap((each) => [scale(unitAxis(each), 1), scale(unitAxis(each), -1)])
    .reduce((best, each) => (dot(each, facing) > dot(best, facing) ? each : best))
  const out = side.findIndex((each) => each !== 0) as 0 | 1 | 2
  const offset = size[out]! / 2 + gap
  const length = Math.min(Math.max(size[axis]! * f.arrowCover, span * f.arrowShortest), span * f.arrowLongest)
  const base = add(centre, scale(side, offset))
  const ends = [add(base, scale(a, -length / 2)), add(base, scale(a, length / 2))]
  return { points: oriented(ends, sign), normal: side, heads: headsOf(sign) }
}

function alongRoute(route: readonly Point[]): readonly Point[] {
  const lengths = route.slice(1).map((point, at) => Math.hypot(...sub(point, route[at]!)))
  const total = lengths.reduce((sum, each) => sum + each, 0)
  const [from, to] = [total * f.flowTrim, total * (1 - f.flowTrim)]
  const out: Point[] = []
  let walked = 0
  route.slice(1).forEach((point, at) => {
    const start = route[at]!
    const length = lengths[at]!
    const at0 = Math.max(from, walked)
    const at1 = Math.min(to, walked + length)
    if (at1 > at0 && length > 0) {
      const p0 = add(start, scale(sub(point, start), (at0 - walked) / length))
      const p1 = add(start, scale(sub(point, start), (at1 - walked) / length))
      if (out.length === 0) out.push(p0)
      out.push(p1)
    }
    walked += length
  })
  return out
}

function tangents(points: readonly Point[]): readonly Point[] {
  return points.map((_, at) => unit(sub(points[Math.min(at + 1, points.length - 1)]!, points[Math.max(at - 1, 0)]!)))
}

function trimmed(points: readonly Point[], heads: readonly (0 | 1)[], cut: number): readonly Point[] {
  let out = [...points]
  for (const head of heads) {
    const list = head === 1 ? out : [...out].reverse()
    let left = cut
    while (list.length > 2 && Math.hypot(...sub(list.at(-1)!, list.at(-2)!)) <= left) {
      left -= Math.hypot(...sub(list.at(-1)!, list.at(-2)!))
      list.pop()
    }
    const [last, before] = [list.at(-1)!, list.at(-2)!]
    const length = Math.hypot(...sub(last, before))
    list[list.length - 1] = add(before, scale(sub(last, before), Math.max(0, (length - left) / (length || 1))))
    out = head === 1 ? list : list.reverse()
  }
  return out
}

export function arrowShape(arrow: Arrow, host: Host, span: number, view: View): ArrowShape {
  const { points, normal, heads } = spineOf(arrow, host, span, view)
  const [head, wing, half] = [span * f.arrowHead, span * f.arrowWing, span * f.arrowHalf]
  const body = trimmed(points, heads, head)
  const along = tangents(body)
  const across = (at: number) => unit(cross(normal, along[at]!))
  const beside = (at: number, by: number) => add(body[at]!, scale(across(at), by))
  const left = body.map((_, at) => beside(at, half))
  const right = body.map((_, at) => beside(at, -half)).reverse()
  const last = body.length - 1
  const endCap = heads.includes(1) ? [beside(last, wing), points.at(-1)!, beside(last, -wing)] : []
  const startCap = heads.includes(0) ? [beside(0, -wing), points[0]!, beside(0, wing)] : []
  const outline = [...left, ...endCap, ...right, ...startCap].map((point) => project(point, view))
  const tips = heads.map((end) => project(end === 1 ? points.at(-1)! : points[0]!, view))
  return { outline, tips, middle: project(body[Math.floor(body.length / 2)]!, view) }
}

export const hostOf = (bounds: readonly Bounds[], route?: readonly Triple[], by: Triple = [0, 0, 0]): Host => ({
  bounds: [0, 1, 2].map((axis) => [
    Math.min(...bounds.map((each) => each[axis]![0])),
    Math.max(...bounds.map((each) => each[axis]![1])),
  ]) as unknown as Bounds,
  ...(route === undefined ? {} : { route: route.map((point) => add(point, by)) }),
})

const seenFrom = (motion: Motion, share: number) => (motion === "turn" ? share >= f.edgeOn : share <= f.headOn)

type Need = { readonly motion: Motion; readonly axis: 0 | 1 | 2 }

const shows = (needs: readonly Need[], facing: Point) =>
  needs.every(({ motion, axis }) => seenFrom(motion, Math.abs(facing[axis]!)))

function nearestCamera(needs: readonly Need[], camera: Camera, work: { work: number }): Camera | undefined {
  let best: { readonly camera: Camera; readonly cost: number } | undefined
  for (let azimuth = -f.halfTurn; azimuth < f.halfTurn; azimuth += f.cameraStep)
    for (let elevation = f.lowestElevation; elevation <= f.highestElevation; elevation += f.cameraStep) {
      work.work += needs.length
      if (!shows(needs, toward(viewOf({ azimuth, elevation })))) continue
      const turned = Math.abs(((azimuth - camera.azimuth + f.azimuthLimit + f.halfTurn) % f.azimuthLimit) - f.halfTurn)
      const cost = turned + Math.abs(elevation - camera.elevation)
      if (best === undefined || cost < best.cost) best = { camera: { azimuth, elevation }, cost }
    }
  return best?.camera
}

export function arrowProblems(
  arrows: readonly Arrow[],
  camera: Camera,
  work: { work: number } = { work: 0 },
): readonly { code: string; says: string }[] {
  const facing = toward(viewOf(camera))
  const needs = [
    ...new Map(
      arrows.flatMap(({ motion, way: { axis } }) =>
        axis === "along" ? [] : [[`${motion === "turn" ? "turn" : "move"} ${String(axis)}`, { motion, axis }] as const],
      ),
    ).values(),
  ]
  if (shows(needs, facing)) return []
  const every = nearestCamera(needs, camera, work)
  return arrows.flatMap(({ name, motion, way }) => {
    if (way.axis === "along") return []
    if (seenFrom(motion, Math.abs(facing[way.axis]!))) return []
    const axis = "xyz"[way.axis]!
    const { azimuth, elevation } = every ?? nearestCamera([{ motion, axis: way.axis }], camera, work) ?? camera
    const fix = ` Set the figure's camera to { azimuth: ${String(azimuth)}, elevation: ${String(elevation)} } with update({ target: figure, props: { camera } }); nudging a drawn layer detaches the figure and silences its checks.`
    return [
      {
        code: "figure-arrow-unseen",
        says:
          motion === "turn"
            ? `${quote(name)} turns round the ${axis} axis, which lies across the view, so its arc is seen edge-on.${fix}`
            : `${quote(name)} points along ${axis}, straight at the reader, so it shows as a dot.${fix}`,
      },
    ]
  })
}

const inward = /\b(in|inlet|intake|suction|supply|feed)\b/i
const outward = /\b(out|outlet|discharge|exhaust|spout|drain)\b/i

export function flowProblems(scene: Scene): readonly { code: string; says: string }[] {
  const middles = scene.parts.flatMap((part) =>
    part.kind === "box"
      ? [add(part.at, scale(part.size, 1 / 2))]
      : part.kind === "cylinder"
        ? [add(part.at, [0, 0, part.height / 2])]
        : [],
  )
  if (middles.length === 0) return []
  const centre = scale(middles.reduce(add), 1 / middles.length)
  const away = (point: Point) => Math.hypot(...sub(point, centre))
  return scene.arrows.flatMap(({ name, on, way }) => {
    const pipe = scene.parts.find((part) => part.name === on)
    if (way.axis !== "along" || pipe?.kind !== "pipe") return []
    const words = `${name} ${on}`
    const [isIn, isOut] = [inward.test(words), outward.test(words)]
    if (isIn === isOut) return []
    const [from, to] = way.sign > 0 ? [pipe.points[0]!, pipe.points.at(-1)!] : [pipe.points.at(-1)!, pipe.points[0]!]
    if (Math.abs(away(to) - away(from)) <= pipe.radius || away(to) < away(from) === isIn) return []
    const flip = way.sign > 0 ? "back" : "forward"
    return [
      {
        code: "figure-arrow-backward",
        says: `${quote(name)} is named for flow ${isIn ? "into" : "out of"} the machine, but it runs ${isIn ? "away from" : "toward"} it along ${quote(on)}: forward runs from a pipe's first point to its last. Set its move to ${quote(flip)} with update({ target: figure, props: { parts } }).`,
      },
    ]
  })
}
