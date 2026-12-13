import { pathSegments } from "../../layout/index.js"
import { ringArea, subpathsOf } from "../flatten.js"
import { resolve } from "../resolve.js"

export function pathArea(d: string): number {
  const rings = subpathsOf(pathSegments(d), 1e-3)
    .filter((s) => s.points.length > 2)
    .map((s) => s.points)
  return resolve([rings], (w) => w[0] !== 0).reduce((sum, ring) => sum + ringArea(ring), 0)
}
