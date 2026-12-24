import type { Point } from "../model/index.js"
import type { PathSegment } from "./path-segments.js"

const steepest = 3
const settled = (guess: number, along: number) => (guess * along <= 0 ? 0 : guess)

export function steadySlopes(points: readonly Point[]): readonly number[] {
  const runs = points.slice(1).map((to, at) => to.x - points[at]!.x)
  const steps = points.slice(1).map((to, at) => (to.y - points[at]!.y) / runs[at]!)
  const last = steps.length - 1
  if (last < 1) return points.map(() => steps[0] ?? 0)
  const inner = steps.slice(1).map((after, at) => {
    const before = steps[at]!
    if (before * after <= 0) return 0
    const [run, next] = [runs[at]!, runs[at + 1]!]
    const mean = (before * next + after * run) / (run + next)
    return Math.sign(mean) * Math.min(Math.abs(mean), steepest * Math.abs(before), steepest * Math.abs(after))
  })
  return [
    settled(2 * steps[0]! - inner[0]!, steps[0]!),
    ...inner,
    settled(2 * steps[last]! - inner.at(-1)!, steps[last]!),
  ]
}

const third = 1 / 3

export function dataPath(points: readonly Point[]): readonly PathSegment[] {
  const slopes = steadySlopes(points)
  return points.map((to, at): PathSegment => {
    if (at === 0) return { kind: "move", to }
    const from = points[at - 1]!
    const [leaving, arriving] = [slopes[at - 1]!, slopes[at]!]
    const step = (to.y - from.y) / (to.x - from.x)
    if ((step - leaving) * (arriving - step) <= 0) {
      const reach = (to.x - from.x) * third
      return {
        kind: "cubic",
        c1: { x: from.x + reach, y: from.y + reach * leaving },
        c2: { x: to.x - reach, y: to.y - reach * arriving },
        to,
      }
    }
    const x = (to.y - from.y + leaving * from.x - arriving * to.x) / (leaving - arriving)
    const corner = { x, y: from.y + leaving * (x - from.x) }
    const toward = (end: Point) => ({
      x: end.x + 2 * third * (corner.x - end.x),
      y: end.y + 2 * third * (corner.y - end.y),
    })
    return { kind: "cubic", c1: toward(from), c2: toward(to), to }
  })
}
