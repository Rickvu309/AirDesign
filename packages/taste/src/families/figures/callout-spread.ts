import type { Flat } from "./camera.js"

type Leader = readonly [Flat, Flat]
type Reach = { readonly crowd: number; readonly graze: number }

const turn = (p: Flat, q: Flat, r: Flat) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))

export const crosses = (a: Leader, b: Leader) =>
  turn(a[0], a[1], b[0]) * turn(a[0], a[1], b[1]) < 0 && turn(b[0], b[1], a[0]) * turn(b[0], b[1], a[1]) < 0

const apart = (a: Flat, b: Flat) => Math.hypot(a[0] - b[0], a[1] - b[1])

function off([x, y]: Flat, [[ax, ay], [bx, by]]: Leader) {
  const [dx, dy] = [bx - ax, by - ay]
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

export function faults(points: readonly Flat[], leaders: readonly Leader[], names: readonly string[], reach: Reach) {
  const blamed = points.map(() => 0)
  for (let a = 0; a < points.length; a++)
    for (let b = a + 1; b < points.length; b++) {
      if (crosses(leaders[a]!, leaders[b]!)) [blamed[a], blamed[b]] = [blamed[a]! + 1, blamed[b]! + 1]
      if (names[a] === names[b]) continue
      if (apart(points[a]!, points[b]!) < reach.crowd) [blamed[a], blamed[b]] = [blamed[a]! + 1, blamed[b]! + 1]
      for (const [own, other] of [
        [a, b],
        [b, a],
      ] as const)
        if (apart(points[own]!, points[other]!) >= reach.graze && off(points[other]!, leaders[own]!) < reach.graze)
          [blamed[own], blamed[other]] = [blamed[own]! + 1, blamed[other]! + 1]
    }
  return blamed
}

export function spread<Tops>(
  points: readonly Flat[],
  choices: readonly (readonly Flat[])[],
  names: readonly string[],
  lead: (points: readonly Flat[], tops: Tops) => readonly Leader[],
  stack: (points: readonly Flat[]) => Tops,
  reach: Reach,
) {
  const dots = [...points]
  let tops = stack(dots)
  const total = (blamed: readonly number[]) => blamed.reduce((sum, each) => sum + each, 0)
  let blamed = faults(dots, lead(dots, tops), names, reach)
  const movable = dots
    .map((_, at) => at)
    .filter((at) => choices[at]!.length > 0)
    .toSorted((a, b) => choices[b]!.length - choices[a]!.length || a - b)
  for (let round = 0; round < 2 && total(blamed) > 0; round++)
    for (const at of movable) {
      if (blamed[at] === 0) continue
      for (const spot of choices[at]!) {
        const tried = dots.with(at, spot)
        const laid = stack(tried)
        const found = faults(tried, lead(tried, laid), names, reach)
        if (total(found) >= total(blamed)) continue
        dots[at] = spot
        ;[tops, blamed] = [laid, found]
        break
      }
    }
  return { points: dots, tops }
}
