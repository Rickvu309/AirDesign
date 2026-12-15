import { mangaFacts as f } from "./facts.js"

export type Vec3 = readonly [number, number, number]
export type Flat = readonly [number, number]
export type View = {
  readonly turn: number
  readonly tilt: number
  readonly lean: number
  readonly lens?: number
  readonly centre?: Vec3
}
export type Turn = readonly [Vec3, Vec3, Vec3]

const rad = (deg: number) => (deg * Math.PI) / f.halfTurn

export const identity: Turn = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

export function times(a: Turn, b: Turn): Turn {
  const row = (r: Vec3): Vec3 => [
    r[0] * b[0][0] + r[1] * b[1][0] + r[2] * b[2][0],
    r[0] * b[0][1] + r[1] * b[1][1] + r[2] * b[2][1],
    r[0] * b[0][2] + r[1] * b[1][2] + r[2] * b[2][2],
  ]
  return [row(a[0]), row(a[1]), row(a[2])]
}

export function apply(m: Turn, [a, b, c]: Vec3): Vec3 {
  return [
    m[0][0] * a + m[0][1] * b + m[0][2] * c,
    m[1][0] * a + m[1][1] * b + m[1][2] * c,
    m[2][0] * a + m[2][1] * b + m[2][2] * c,
  ]
}

const spin = (deg: number) => [Math.cos(rad(deg)), Math.sin(rad(deg))] as const

export const about = {
  x: (deg: number): Turn => {
    const [c, s] = spin(deg)
    return [
      [1, 0, 0],
      [0, c, -s],
      [0, s, c],
    ]
  },
  y: (deg: number): Turn => {
    const [c, s] = spin(deg)
    return [
      [c, 0, s],
      [0, 1, 0],
      [-s, 0, c],
    ]
  },
  z: (deg: number): Turn => {
    const [c, s] = spin(deg)
    return [
      [c, -s, 0],
      [s, c, 0],
      [0, 0, 1],
    ]
  },
}

export const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scaled = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]

const turnOf = ({ turn, tilt, lean }: View): Turn => times(about.z(-lean), times(about.x(tilt), about.y(turn)))

const lensOf = (lens: number | undefined, depth: number) =>
  lens === undefined || lens <= 0 ? 1 : lens / Math.max(lens - depth, lens / f.lensFloor)

export function project(point: Vec3, view: View): Vec3 {
  const [across, up, depth] = apply(turnOf(view), point)
  const k = lensOf(view.lens, depth)
  return [across * k, -up * k, depth]
}

const cameraScale = (depth: number) => {
  const base = lensOf(f.lens, depth)
  if (depth < f.nearStart) return base
  const extra = depth > f.nearFade ? f.nearTail : Math.min(f.nearBoost, (depth - f.nearStart) * f.nearGain)
  return base * (1 + extra)
}

const depthPast = (point: Vec3, centre: Vec3, view: View) => {
  const turn = turnOf(view)
  return apply(turn, point)[2] - apply(turn, centre)[2]
}

export function nearness(point: Vec3, view: View): number {
  const centre = view.centre
  if (centre === undefined) return 1
  return lensOf(f.lens, depthPast(point, centre, view))
}

export function bulk(point: Vec3, view: View): number {
  const centre = view.centre
  if (centre === undefined) return 1
  return cameraScale(depthPast(point, centre, view))
}

export const flat = (point: Vec3, view: View): Flat => {
  const [across, down] = project(point, view)
  return [across, down]
}
