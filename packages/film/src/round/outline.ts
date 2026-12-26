import { circle as turn, clamp } from "../pose/numbers.js"
import { type Circle, type Edges, facing, within } from "./edges.js"

export const spokes = 64
const steps = 33

const spokeAt = (spoke: number) => [Math.cos((spoke / spokes) * turn), Math.sin((spoke / spokes) * turn)] as const

function gainsOf(edges: Edges, { x, y, r }: Circle, strong: number, out: (step: number) => number): Float32Array {
  const gains = new Float32Array(spokes * steps)
  for (let spoke = 0; spoke < spokes; spoke++)
    for (let step = 0; step < steps; step++) {
      let gain = 0
      for (const aside of [-0.3, 0, 0.3]) {
        const [right, under] = spokeAt(spoke + aside)
        const column = Math.round(x + r * out(step) * right)
        const row = Math.round(y + r * out(step) * under)
        if (!within(edges, column, row)) continue
        const at = row * edges.wide + column
        const faced = Math.max(0, facing(edges, at, right, under) - 0.5)
        gain += (Math.min(2.5, edges.power[at]! / strong) ** 0.7 * faced) / 1.5
      }
      gains[spoke * steps + step] = gain - 0.25 * (step / (steps - 1) - 0.5) ** 2
    }
  return gains
}

export function lineRound(edges: Edges, circle: Circle, strong: number, span: number): number[] {
  const out = (step: number) => 1 + (step / (steps - 1) - 0.5) * 2 * span
  const gains = gainsOf(edges, circle, strong, out)
  const stiff = 0.1 * (span / 0.12) ** 2
  const twice = spokes * 2
  const scores = new Float32Array(twice * steps)
  const came = new Int16Array(twice * steps)
  for (let at = 0; at < twice; at++)
    for (let step = 0; step < steps; step++) {
      let best = at === 0 ? 0 : -Infinity
      let from = step
      for (let near = Math.max(0, step - 3); at > 0 && near <= Math.min(steps - 1, step + 3); near++) {
        const score = scores[(at - 1) * steps + near]! - stiff * (near - step) ** 2
        if (score <= best) continue
        best = score
        from = near
      }
      scores[at * steps + step] = best + gains[(at % spokes) * steps + step]!
      came[at * steps + step] = from
    }
  const ends = scores.subarray((twice - 1) * steps)
  let step = ends.indexOf(ends.reduce((most, score) => Math.max(most, score)))
  const line = new Array<number>(twice)
  for (let at = twice - 1; at >= 0; at--) {
    line[at] = out(step)
    step = came[at * steps + step]!
  }
  return Array.from({ length: spokes }, (_, spoke) => line[spoke + (spoke < spokes / 2 ? spokes : 0)]!)
}

export type Point = readonly [x: number, y: number]

function circleOf(points: readonly Point[]): Circle | null {
  const { length } = points
  if (length < 8) return null
  const x = points.reduce((sum, point) => sum + point[0], 0) / length
  const y = points.reduce((sum, point) => sum + point[1], 0) / length
  let [uu, uv, vv, uz, vz, zz] = [0, 0, 0, 0, 0, 0]
  for (const [px, py] of points) {
    const [u, v] = [px - x, py - y]
    const z = u * u + v * v
    uu += u * u
    uv += u * v
    vv += v * v
    uz += u * z
    vz += v * z
    zz += z
  }
  const whole = uu * vv - uv * uv
  if (Math.abs(whole) < 1e-6) return null
  const right = (uz * vv - vz * uv) / whole / 2
  const under = (vz * uu - uz * uv) / whole / 2
  return { x: right + x, y: under + y, r: Math.sqrt(right * right + under * under + zz / length) }
}

const middleOf = (values: readonly number[]) => [...values].sort((one, other) => one - other)[values.length >> 1] ?? 0

export function circleThrough(points: readonly Point[]): Circle | null {
  let best = circleOf(points)
  for (let round = 0; round < 5 && best !== null; round++) {
    const { x, y, r } = best
    const misses = points.map((point) => Math.abs(Math.hypot(point[0] - x, point[1] - y) - r))
    const limit = Math.max(0.6, 0.012 * r, 2.5 * middleOf(misses))
    const kept = points.filter((_, at) => misses[at]! <= limit)
    if (kept.length < points.length * 0.4) break
    best = circleOf(kept) ?? best
  }
  return best
}

export const pointsOn = ({ x, y, r }: Circle, line: readonly number[]): Point[] =>
  line.map((out, spoke) => {
    const [right, under] = spokeAt(spoke)
    return [x + r * out * right, y + r * out * under]
  })

const roundEnough = 0.012

export function outlineOf(edges: Edges, circle: Circle, strong: number): readonly number[] | null {
  const line = lineRound(edges, circle, strong, 0.1)
  const at = (spoke: number) => line[(spoke + spokes) % spokes]!
  const even = line.map((out, spoke) => 0.25 * at(spoke - 1) + 0.5 * out + 0.25 * at(spoke + 1))
  const off = Math.sqrt(even.reduce((sum, out) => sum + (out - 1) ** 2, 0) / spokes)
  return off < roundEnough ? null : even.map((out) => clamp(out, 0.8, 1.2))
}
