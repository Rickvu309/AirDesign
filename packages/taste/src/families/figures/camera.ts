import { figureFacts as f } from "./facts.js"
import type { Point } from "./solids/index.js"
export type Flat = readonly [number, number]
export type { Point } from "./solids/index.js"
export type Camera = { readonly azimuth: number; readonly elevation: number }

export type View = {
  readonly sinA: number
  readonly cosA: number
  readonly sinE: number
  readonly cosE: number
}

const radians = Math.PI / f.halfTurn

export function viewOf({ azimuth, elevation }: Camera): View {
  const a = azimuth * radians
  const e = elevation * radians
  return { sinA: Math.sin(a), cosA: Math.cos(a), sinE: Math.sin(e), cosE: Math.cos(e) }
}

export const project = ([x, y, z]: Point, { sinA, cosA, sinE, cosE }: View): Flat => [
  x * sinA - y * cosA,
  (x * cosA + y * sinA) * sinE - z * cosE,
]

export const depthOf = ([x, y, z]: Point, { sinA, cosA, sinE, cosE }: View) => (x * cosA + y * sinA) * cosE + z * sinE

export const toward = ({ sinA, cosA, sinE, cosE }: View): Point => [cosA * cosE, sinA * cosE, sinE]

export const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export function hullOf(points: readonly Flat[]): readonly number[] {
  const sorted = points
    .map((_, at) => at)
    .sort((a, b) => points[a]![0] - points[b]![0] || points[a]![1] - points[b]![1])
  if (sorted.length < f.triple) return sorted
  const cross = (o: number, a: number, b: number) => {
    const [ox, oy] = points[o]!
    const [ax, ay] = points[a]!
    const [bx, by] = points[b]!
    return (ax - ox) * (by - oy) - (ay - oy) * (bx - ox)
  }
  const half = (list: readonly number[]) => {
    const out: number[] = []
    for (const at of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, at) <= 0) out.pop()
      out.push(at)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

export const convexHull = (points: readonly Flat[]): readonly Flat[] => hullOf(points).map((at) => points[at]!)

export type Plan = { readonly points: readonly Flat[]; readonly curved: readonly boolean[] }

export function roundedPlan(x: number, y: number, w: number, d: number, r: number, steps = f.cornerSteps): Plan {
  const radius = Math.max(0, Math.min(r, w / 2, d / 2))
  if (radius === 0)
    return {
      points: [
        [x, y],
        [x + w, y],
        [x + w, y + d],
        [x, y + d],
      ],
      curved: [false, false, false, false],
    }
  const corners: readonly (readonly [number, number, number])[] = [
    [x + w - radius, y + radius, -f.quarterTurn],
    [x + w - radius, y + d - radius, 0],
    [x + radius, y + d - radius, f.quarterTurn],
    [x + radius, y + radius, f.halfTurn],
  ]
  const points = corners.flatMap(([cx, cy, start]) =>
    Array.from({ length: steps + 1 }, (_, step): Flat => {
      const angle = (start + (f.quarterTurn * step) / steps) * radians
      return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
    }),
  )
  return { points, curved: points.map((_, at) => at % (steps + 1) !== steps) }
}

export const circle = (cx: number, cy: number, radius: number, steps: number): readonly Flat[] =>
  Array.from({ length: steps }, (_, step): Flat => {
    const angle = (step / steps) * Math.PI * 2
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
  })

export function runsOf(flags: readonly boolean[], want: boolean): readonly (readonly number[])[] {
  const count = flags.length
  const start = flags.findIndex((flag, at) => flag !== flags[(at + count - 1) % count])
  if (start < 0) return flags[0] === want ? [Array.from({ length: count + 1 }, (_, at) => at % count)] : []
  const runs: number[][] = []
  let run: number[] | null = null
  for (let step = 0; step < count; step += 1) {
    const at = (start + step) % count
    if (flags[at] === want) {
      run ??= [at]
      run.push((at + 1) % count)
    } else if (run !== null) {
      runs.push(run)
      run = null
    }
  }
  if (run !== null) runs.push(run)
  return runs
}
