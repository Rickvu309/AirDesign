import { combinePaths, offsetPath, pathIslands, pathSegments } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import { type Paint, mapped } from "./ink.js"
import { type Joint, type Skeleton } from "./skeleton.js"
import { type Flat, type Vec3, type View, flat } from "./view.js"

const o = counts({
  fine: 0.012,
  tiny: 0.000001,
  reach: 4,
  inward: 1.1,
  armpit: 1.6,
  traced: 8,
  samples: 6,
})

export const fine = o.fine
export const pointsOf = (d: string): Flat[] =>
  pathSegments(d).flatMap((segment) => (segment.kind === "close" ? [] : [[segment.to.x, segment.to.y] as Flat]))
const mixed = (a: Flat, c: Flat, u: number): Flat => [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u]
export const tracedOf = (d: string): Flat[] => {
  const out: Flat[] = []
  for (const segment of pathSegments(d)) {
    if (segment.kind === "close") continue
    const to: Flat = [segment.to.x, segment.to.y]
    const from = out[out.length - 1]
    if (segment.kind === "cubic" && from !== undefined) {
      const c1: Flat = [segment.c1.x, segment.c1.y]
      const c2: Flat = [segment.c2.x, segment.c2.y]
      for (let k = 1; k < o.samples; k++) {
        const u = k / o.samples
        const [q0, q1, q2] = [mixed(from, c1, u), mixed(c1, c2, u), mixed(c2, to, u)]
        out.push(mixed(mixed(q0, q1, u), mixed(q1, q2, u), u))
      }
    }
    out.push(to)
  }
  return out
}
export const union = (paths: readonly string[]) => {
  const ready = paths.filter((d) => d.length > 0)
  return ready.length < 2 ? (ready[0] ?? "") : combinePaths("union", ready, fine)
}
export const cut = (d: string, by: string) =>
  d.length === 0 || by.length === 0 ? d : largest(combinePaths("subtract", [d, by], fine))
export const within = (d: string, by: string) =>
  d.length === 0 || by.length === 0 ? d : largest(combinePaths("intersect", [d, by], fine))
const areaOf = (d: string) => {
  const points = pointsOf(d)
  return Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length]!
      return sum + x * ny - nx * y
    }, 0),
  )
}
const largest = (d: string) => {
  const islands = pathIslands(d)
  return islands.length < 2 ? d : islands.reduce((best, each) => (areaOf(each) > areaOf(best) ? each : best))
}
export const solid = (d: string): string =>
  pathIslands(d)
    .map((island) => {
      const rings = island.split(/(?=M)/)
      return rings.reduce((best, each) => (areaOf(each) > areaOf(best) ? each : best))
    })
    .join("")
export const grown = (d: string, k: number): string => {
  if (d.length === 0 || k === 0) return d
  for (let tries = 0, tolerance = fine; tries <= 2; tries++, tolerance /= 2) {
    const next = offsetPath(d, k, { tolerance })
    if (next.length > 0) return next
  }
  return d
}
export const eased = (d: string, ease: number) => (ease <= 0 ? d : grown(d, ease))
export const closed = (d: string, k: number) => grown(grown(d, k), -k)
export const softened = (d: string, k: number) => grown(grown(d, -k), k)

export const quad = (points: readonly Flat[]) =>
  `M${points.map(([px, py]) => `${String(Math.round(px * f.rounding) / f.rounding)} ${String(Math.round(py * f.rounding) / f.rounding)}`).join("L")}Z`

export const unitOf = ([x, y]: Flat, fallback: Flat): Flat => {
  const length = Math.hypot(x, y)
  return length < o.tiny ? fallback : [x / length, y / length]
}

function side(from: Flat, to: Flat, keep: Flat, reach: number = o.reach): string {
  const along = unitOf([to[0] - from[0], to[1] - from[1]], [1, 0])
  let normal: Flat = [-along[1], along[0]]
  if ((keep[0] - from[0]) * normal[0] + (keep[1] - from[1]) * normal[1] < 0) normal = [-normal[0], -normal[1]]
  const a: Flat = [from[0] - along[0] * reach, from[1] - along[1] * reach]
  const b: Flat = [from[0] + along[0] * reach, from[1] + along[1] * reach]
  return quad([
    a,
    b,
    [b[0] + normal[0] * reach, b[1] + normal[1] * reach],
    [a[0] + normal[0] * reach, a[1] + normal[1] * reach],
  ])
}

export function across(at: Flat, bone: Flat, keep: Flat, reach: number = o.reach): string {
  return side(at, [at[0] - bone[1], at[1] + bone[0]], keep, reach)
}

export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

export function capOf(
  skeleton: Skeleton,
  view: View,
  [root, next, toward]: readonly [Joint, Joint, Joint],
  girth: number,
  [spread, lift, reach]: readonly [number, number, number],
) {
  const [s, e, n] = [root, next, toward].map((joint) => flat(skeleton.joints[joint].at, view)) as [Flat, Flat, Flat]
  const bone = unitOf([e[0] - s[0], e[1] - s[1]], [0, 1])
  let out: Flat = [-bone[1], bone[0]]
  if ((n[0] - s[0]) * out[0] + (n[1] - s[1]) * out[1] > 0) out = [-out[0], -out[1]]
  const r = girth
  const outer: Flat = [s[0] + out[0] * r * spread - bone[0] * r * lift, s[1] + out[1] * r * spread - bone[1] * r * lift]
  const inner: Flat = [
    s[0] - out[0] * r * o.inward + bone[0] * r * o.armpit,
    s[1] - out[1] * r * o.inward + bone[1] * r * o.armpit,
  ]
  return side(outer, inner, n, r * reach)
}

export function shadowOf(d: string, light: number, reach: number): string {
  const rad = (light * Math.PI) / f.halfTurn
  const moved = mapped(d, (x, y) => [x + Math.cos(rad) * reach, y - Math.sin(rad) * reach])
  const left = combinePaths("subtract", [d, moved], fine)
  return left.length < o.traced ? "" : left
}

export const darker = (paint: Paint | undefined): Paint => (paint === "paper" || paint === undefined ? "tone" : "shade")
