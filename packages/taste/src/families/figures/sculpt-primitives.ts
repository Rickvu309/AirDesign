import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { radiansPer, refuse } from "./mesh-math.js"

const primitiveFacts = counts({ mostPoints: 32, hundredths: 100 })

export type Raw = Readonly<Record<string, unknown>>
export type Box = readonly [number, number, number, number, number, number]
export type Distance = (x: number, y: number, z: number) => number

export const kinds: Readonly<Record<string, readonly string[]>> = {
  sphere: ["at", "radius"],
  ellipsoid: ["at", "radii", "rotate"],
  capsule: ["points", "radius"],
  box: ["at", "size", "round", "rotate"],
  torus: ["at", "radius", "tube", "rotate"],
}

const norm = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

export const isRaw = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value)
export function size(value: unknown, label: string, least: number = figureFacts.smallest): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < least || value > figureFacts.reach)
    refuse(`a sculpt needs ${label} as a number from ${String(least)} to ${String(figureFacts.reach)}`)
  return value
}

function point(value: unknown, label: string): Point {
  if (
    !Array.isArray(value) ||
    value.length !== figureFacts.triple ||
    !value.every((v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= figureFacts.reach)
  )
    refuse(
      `a sculpt needs ${label} as [x, y, z], each from -${String(figureFacts.reach)} to ${String(figureFacts.reach)}`,
    )
  return [value[0] as number, value[1] as number, value[2] as number]
}

function sides(value: unknown, label: string): Point {
  const [x, y, z] = point(value, label)
  if (Math.min(x, y, z) < figureFacts.smallest)
    refuse(`a sculpt needs each of ${label} from ${String(figureFacts.smallest)} to ${String(figureFacts.reach)}`)
  return [x, y, z]
}

type Turn = (x: number, y: number, z: number) => Point
type Matrix = readonly [number, number, number, number, number, number, number, number, number]

function turnOf(value: unknown, label: string): { m: Matrix; world: Turn } {
  const [rx, ry, rz] = value === undefined ? ([0, 0, 0] as const) : point(value, label)
  const sx = Math.sin(rx * radiansPer),
    cx = Math.cos(rx * radiansPer),
    sy = Math.sin(ry * radiansPer),
    cy = Math.cos(ry * radiansPer),
    sz = Math.sin(rz * radiansPer),
    cz = Math.cos(rz * radiansPer)
  const world: Turn = (x, y, z) => {
    const v = y * cx - z * sx,
      w = y * sx + z * cx,
      u = x * cy + w * sy
    return [u * cz - v * sz, u * sz + v * cz, w * cy - x * sy]
  }
  const columns = [world(1, 0, 0), world(0, 1, 0), world(0, 0, 1)]
  const m = columns.flatMap((c) => [...c]) as unknown as Matrix
  return { m, world }
}

function turnedBounds(world: Turn, at: Point, half: Point): Box {
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        const corner = world(sx * half[0], sy * half[1], sz * half[2])
        for (let axis = 0; axis < figureFacts.triple; axis++) {
          box[axis] = Math.min(box[axis]!, corner[axis]! + at[axis]!)
          box[axis + figureFacts.triple] = Math.max(box[axis + figureFacts.triple]!, corner[axis]! + at[axis]!)
        }
      }
  return box as unknown as Box
}

function roundCone(a: Point, b: Point, r1: number, r2: number): Distance {
  const bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2]
  const l2 = bx * bx + by * by + bz * bz
  const rr = r1 - r2
  const a2 = l2 - rr * rr
  const il2 = 1 / l2
  return (x, y, z) => {
    const px = x - a[0],
      py = y - a[1],
      pz = z - a[2]
    const along = px * bx + py * by + pz * bz
    const past = along - l2
    const qx = px * l2 - bx * along,
      qy = py * l2 - by * along,
      qz = pz * l2 - bz * along
    const x2 = qx * qx + qy * qy + qz * qz
    const y2 = along * along * l2
    const z2 = past * past * l2
    const k = Math.sign(rr) * rr * rr * x2
    if (Math.sign(past) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2
    if (Math.sign(along) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1
    return (Math.sqrt(x2 * a2 * il2) + along * rr) * il2 - r1
  }
}

export type Shape = { distances: { distance: Distance; bounds: Box }[]; thinnest: number; hole?: number }

function sphere(raw: Raw, label: string): Shape {
  const [ax, ay, az] = point(raw.at, label + " at")
  const r = size(raw.radius, label + " radius")
  return {
    distances: [
      {
        distance: (x, y, z) => norm(x - ax, y - ay, z - az) - r,
        bounds: [ax - r, ay - r, az - r, ax + r, ay + r, az + r],
      },
    ],
    thinnest: 2 * r,
  }
}

function ellipsoid(raw: Raw, label: string): Shape {
  const at = point(raw.at, label + " at")
  const [rx, ry, rz] = sides(raw.radii, label + " radii")
  const { m, world } = turnOf(raw.rotate, label + " rotate")
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = m
  const [ax, ay, az] = at
  return {
    distances: [
      {
        distance: (x, y, z) => {
          const dx = x - ax,
            dy = y - ay,
            dz = z - az
          const u = m0 * dx + m1 * dy + m2 * dz,
            v = m3 * dx + m4 * dy + m5 * dz,
            w = m6 * dx + m7 * dy + m8 * dz
          const k0 = norm(u / rx, v / ry, w / rz)
          const k1 = norm(u / (rx * rx), v / (ry * ry), w / (rz * rz))
          return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz)
        },
        bounds: turnedBounds(world, at, [rx, ry, rz]),
      },
    ],
    thinnest: 2 * Math.min(rx, ry, rz),
  }
}

function capsule(raw: Raw, label: string): Shape {
  const given = raw.points
  if (!Array.isArray(given) || given.length < 2 || given.length > primitiveFacts.mostPoints)
    refuse(`a sculpt needs ${label} points as a list of 2 to ${String(primitiveFacts.mostPoints)} points`)
  const points = given.map((p: unknown, at) => point(p, `${label} point ${String(at + 1)}`))
  const radii = Array.isArray(raw.radius)
    ? raw.radius.length === points.length
      ? raw.radius.map((r: unknown, at) => size(r, `${label} radius ${String(at + 1)}`))
      : refuse(`a sculpt needs ${label} radius as one number or one per point (${String(points.length)})`)
    : points.map(() => size(raw.radius, label + " radius"))
  const distances = points.slice(1).map((b, at) => {
    const a = points[at]!,
      r1 = radii[at]!,
      r2 = radii[at + 1]!
    const span = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (span <= Math.abs(r1 - r2) + figureFacts.smallest)
      refuse(
        `${label} points ${String(at + 1)} and ${String(at + 2)} are ${String(Math.round(span * primitiveFacts.hundredths) / primitiveFacts.hundredths)} apart, closer than their radii differ: move them apart or drop one`,
      )
    const most = Math.max(r1, r2)
    const bounds: Box = [
      Math.min(a[0], b[0]) - most,
      Math.min(a[1], b[1]) - most,
      Math.min(a[2], b[2]) - most,
      Math.max(a[0], b[0]) + most,
      Math.max(a[1], b[1]) + most,
      Math.max(a[2], b[2]) + most,
    ]
    return { distance: roundCone(a, b, r1, r2), bounds }
  })
  return { distances, thinnest: 2 * Math.min(...radii) }
}

function box(raw: Raw, label: string): Shape {
  const at = point(raw.at, label + " at")
  const [w, d, h] = sides(raw.size, label + " size")
  const round = raw.round === undefined ? 0 : size(raw.round, label + " round", 0)
  if (round > Math.min(w, d, h) / 2) refuse(`${label} round can be at most half its smallest side`)
  const { m, world } = turnOf(raw.rotate, label + " rotate")
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = m
  const [ax, ay, az] = at
  const hx = w / 2 - round,
    hy = d / 2 - round,
    hz = h / 2 - round
  return {
    distances: [
      {
        distance: (x, y, z) => {
          const dx = x - ax,
            dy = y - ay,
            dz = z - az
          const u = m0 * dx + m1 * dy + m2 * dz,
            v = m3 * dx + m4 * dy + m5 * dz,
            s = m6 * dx + m7 * dy + m8 * dz
          const qx = Math.abs(u) - hx,
            qy = Math.abs(v) - hy,
            qz = Math.abs(s) - hz
          return norm(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round
        },
        bounds: turnedBounds(world, at, [w / 2, d / 2, h / 2]),
      },
    ],
    thinnest: Math.min(w, d, h),
  }
}

function torus(raw: Raw, label: string): Shape {
  const at = point(raw.at, label + " at")
  const r = size(raw.radius, label + " radius")
  const tube = size(raw.tube, label + " tube")
  if (tube >= r) refuse(`${label} needs its tube thinner than its radius`)
  const { m, world } = turnOf(raw.rotate, label + " rotate")
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = m
  const [ax, ay, az] = at
  return {
    distances: [
      {
        distance: (x, y, z) => {
          const dx = x - ax,
            dy = y - ay,
            dz = z - az
          const u = m0 * dx + m1 * dy + m2 * dz,
            v = m3 * dx + m4 * dy + m5 * dz,
            w = m6 * dx + m7 * dy + m8 * dz
          return norm(Math.sqrt(u * u + v * v) - r, w, 0) - tube
        },
        bounds: turnedBounds(world, at, [r + tube, r + tube, tube]),
      },
    ],
    thinnest: 2 * tube,
    hole: 2 * (r - tube),
  }
}

export const builders: Readonly<Record<string, (raw: Raw, label: string) => Shape>> = {
  sphere,
  ellipsoid,
  capsule,
  box,
  torus,
}
