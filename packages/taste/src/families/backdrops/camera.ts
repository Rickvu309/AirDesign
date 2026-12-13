import { backdropFacts as f } from "./facts.js"

export type Point = readonly [number, number, number]
export type Flat = readonly [number, number]
export type Camera = {
  readonly at: Flat
  readonly height: number
  readonly turn: number
  readonly tilt: number
  readonly lens: number
}
export type Bounds = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

export const everywhere: Bounds = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity }
export const nowhere: Bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }

export const around = (points: readonly Flat[], start = nowhere): Bounds =>
  points.reduce(
    (box, [x, y]) => ({
      left: Math.min(box.left, x),
      top: Math.min(box.top, y),
      right: Math.max(box.right, x),
      bottom: Math.max(box.bottom, y),
    }),
    start,
  )

export const overlap = (a: Bounds, b: Bounds) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

export type View = {
  readonly eye: Point
  readonly right: Point
  readonly up: Point
  readonly forward: Point
  readonly focal: number
  readonly w: number
  readonly h: number
}

const radians = (degrees: number) => (degrees * Math.PI) / f.halfTurn
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

export function viewOf({ at, height, turn, tilt, lens }: Camera, w: number, h: number, ground = 0): View {
  const [t, p] = [radians(turn), radians(tilt)]
  const across = Math.hypot(w, h)
  return {
    eye: [at[0], at[1], ground + height],
    right: [Math.cos(t), -Math.sin(t), 0],
    up: [-Math.sin(t) * Math.sin(p), -Math.cos(t) * Math.sin(p), Math.cos(p)],
    forward: [Math.sin(t) * Math.cos(p), Math.cos(t) * Math.cos(p), Math.sin(p)],
    focal: (lens * across) / f.filmDiagonal,
    w,
    h,
  }
}

export const cameraOf = (point: Point, view: View): Point => {
  const from = minus(point, view.eye)
  return [dot(from, view.right), dot(from, view.up), dot(from, view.forward)]
}

export const screenOf = ([x, y, z]: Point, view: View): Flat => [
  view.w / 2 + (view.focal * x) / z,
  view.h / 2 - (view.focal * y) / z,
]

export const horizonOf = (view: View) => view.h / 2 + view.focal * (view.up[2] === 0 ? 0 : view.forward[2] / view.up[2])

export const facing = (normal: Point, on: Point, view: View) => dot(normal, minus(view.eye, on)) > f.slack

const cut = (a: Point, b: Point, near: number): Point => {
  const t = (near - a[2]) / (b[2] - a[2])
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]
}

export function clipNear(points: readonly Point[], near = f.near): readonly Point[] {
  const kept: Point[] = []
  points.forEach((point, at) => {
    const next = points[(at + 1) % points.length]!
    const [inside, nextInside] = [point[2] >= near, next[2] >= near]
    if (inside) kept.push(point)
    if (inside !== nextInside) kept.push(cut(point, next, near))
  })
  return kept
}

export function clipSegment(a: Point, b: Point, near = f.near): readonly [Point, Point] | undefined {
  if (a[2] < near && b[2] < near) return undefined
  if (a[2] < near) return [cut(a, b, near), b]
  if (b[2] < near) return [a, cut(a, b, near)]
  return [a, b]
}

type Edge = { readonly inside: (p: Flat) => boolean; readonly cross: (a: Flat, b: Flat) => Flat }
const edgesOf = (w: number, h: number): readonly Edge[] => {
  const atX =
    (x: number) =>
    (a: Flat, b: Flat): Flat => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])]
  const atY =
    (y: number) =>
    (a: Flat, b: Flat): Flat => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y]
  return [
    { inside: (p) => p[0] >= 0, cross: atX(0) },
    { inside: (p) => p[0] <= w, cross: atX(w) },
    { inside: (p) => p[1] >= 0, cross: atY(0) },
    { inside: (p) => p[1] <= h, cross: atY(h) },
  ]
}

export function clipFrame(points: readonly Flat[], w: number, h: number): readonly Flat[] {
  let kept = points
  for (const { inside, cross } of edgesOf(w, h)) {
    const next: Flat[] = []
    kept.forEach((point, at) => {
      const after = kept[(at + 1) % kept.length]!
      if (inside(point)) next.push(point)
      if (inside(point) !== inside(after)) next.push(cross(point, after))
    })
    kept = next
    if (kept.length === 0) return kept
  }
  return kept
}

export function clipLine(a: Flat, b: Flat, w: number, h: number): readonly [Flat, Flat] | undefined {
  let [t0, t1] = [0, 1]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  for (const [p, q] of [
    [-dx, a[0]],
    [dx, w - a[0]],
    [-dy, a[1]],
    [dy, h - a[1]],
  ] as const) {
    if (p === 0) {
      if (q < 0) return undefined
      continue
    }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 > t1) return undefined
  }
  return [
    [a[0] + dx * t0, a[1] + dy * t0],
    [a[0] + dx * t1, a[1] + dy * t1],
  ]
}
