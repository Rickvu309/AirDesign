import { pathSegments } from "../../layout/index.js"
import { ringArea, subpathsOf } from "../flatten.js"
import { clipPath, combinePaths } from "../path-ops.js"
import { resolve } from "../resolve.js"

const ringsOf = (d: string) =>
  subpathsOf(pathSegments(d), 1e-3)
    .filter((s) => s.points.length > 2)
    .map((s) => s.points)

export function pathArea(d: string): number {
  return resolve([ringsOf(d)], (w) => w[0] !== 0).reduce((sum, ring) => sum + ringArea(ring), 0)
}

function pathLength(d: string) {
  return ringsOf(d).reduce(
    (sum, ring) =>
      sum +
      ring.reduce((edge, a, i) => {
        const b = ring[(i + 1) % ring.length]!
        return edge + Math.hypot(b.x - a.x, b.y - a.y)
      }, 0),
    0,
  )
}

export function areaIdentities(a: string, b: string, tolerance: number) {
  const written = 1e-4
  const drift = (...paths: string[]) => (tolerance + written) * paths.reduce((sum, d) => sum + pathLength(d), 0)
  const [areaA, areaB] = [pathArea(a), pathArea(b)]
  const union = combinePaths("union", [a, b], tolerance)
  const both = combinePaths("intersect", [a, b], tolerance)
  const rest = combinePaths("subtract", [a, b], tolerance)
  const either = combinePaths("exclude", [a, b], tolerance)
  const inside = clipPath(a, b, { tolerance })
  const outside = clipPath(a, b, { tolerance, keep: "outside" })
  return [
    { gap: pathArea(union) + pathArea(both) - areaA - areaB, allowed: drift(union, both) },
    { gap: pathArea(rest) + pathArea(both) - areaA, allowed: drift(rest, both) },
    { gap: pathArea(either) - pathArea(union) + pathArea(both), allowed: drift(either, union, both) },
    { gap: pathArea(inside) + pathArea(outside) - areaA, allowed: drift(inside, outside) },
  ]
}
