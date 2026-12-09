import type { Bounds, Prism, Range } from "./prisms.js"

export type Axis = 0 | 1 | 2
export type Core = {
  readonly name: string
  readonly core: Bounds
  readonly bounds: Bounds
  readonly disk: Axis | undefined
  readonly radius: number
  readonly round?: true
}
export type Work = { work: number }

export function coreOf({ part, bounds, name }: Prism): Core {
  const [[x0, x1], [y0, y1], z] = bounds
  if (part.kind === "box") {
    const r = Math.max(0, Math.min(part.round, (x1 - x0) / 2, (y1 - y0) / 2))
    const core: Bounds = [[x0 + r, x1 - r], [y0 + r, y1 - r], z]
    return { name, core, bounds, disk: r > 0 ? 2 : undefined, radius: r }
  }
  const axis: Axis = part.kind === "cylinder" ? 2 : part.axis === "x" ? 0 : 1
  const core = bounds.map((range, at): Range => {
    if (at === axis) return range
    const middle = (range[0] + range[1]) / 2
    return [middle, middle]
  }) as unknown as Bounds
  return { name, core, bounds, disk: axis, radius: part.radius }
}

const third = (one: Axis, two: Axis) => ([0, 1, 2] as const).find((at) => at !== one && at !== two)!

export const gapOf = ([low, high]: Range) => Math.max(0, low, -high)
export function meets(a: Core, b: Core, by: number): boolean {
  const gap = a.core.map(([low, high], at) => gapOf([low - by - b.core[at]![1], high + by - b.core[at]![0]]))
  const disks = [a, b].filter((each) => each.disk !== undefined && each.radius > 0)
  const [first, second] = disks
  if (first === undefined) return gap.every((each) => each === 0)
  if (second === undefined || first.disk === second.disk) {
    const normal = first.disk!
    const across = Math.hypot(...gap.filter((_, at) => at !== normal))
    return gap[normal] === 0 && across <= first.radius + (second?.radius ?? 0)
  }
  const [n1, n2] = [first.disk!, second.disk!]
  const [r1, r2] = [first.radius, second.radius]
  if (gap[n2]! > r1 || gap[n1]! > r2) return false
  return gap[third(n1, n2)]! <= Math.sqrt(r1 * r1 - gap[n2]! ** 2) + Math.sqrt(r2 * r2 - gap[n1]! ** 2)
}

function lowest(a: Core, b: Core, gap: readonly number[]): number | undefined {
  const disks = [a, b].filter((each) => each.disk !== undefined && each.radius > 0)
  const [first, second] = disks
  const [gx, gy] = [gap[0]!, gap[1]!]
  if (first === undefined) return gx === 0 && gy === 0 ? 0 : undefined
  if (second === undefined || first.disk === second.disk) {
    const radius = first.radius + (second?.radius ?? 0)
    if (first.disk === 2) return Math.hypot(gx, gy) <= radius ? 0 : undefined
    const [along, across] = first.disk === 0 ? [gx, gy] : [gy, gx]
    return along === 0 && across <= radius ? Math.sqrt(radius * radius - across * across) : undefined
  }
  const [n1, n2] = [first.disk!, second.disk!]
  const [r1, r2] = [first.radius, second.radius]
  if (n1 !== 2 && n2 !== 2) {
    if (gap[n2]! > r1 || gap[n1]! > r2) return undefined
    return Math.sqrt(r1 * r1 - gap[n2]! ** 2) + Math.sqrt(r2 * r2 - gap[n1]! ** 2)
  }
  const [flat, flatRadius, roundRadius] = n1 === 2 ? [n2, r1, r2] : [n1, r2, r1]
  const shared = third(n1, n2)
  if (gap[flat]! > flatRadius) return undefined
  const left = gap[shared]! - Math.sqrt(flatRadius * flatRadius - gap[flat]! ** 2)
  if (left <= 0) return roundRadius
  return left <= roundRadius ? Math.sqrt(roundRadius * roundRadius - left * left) : undefined
}

export function firstContact(a: Core, b: Core): number | undefined {
  const gap = a.core.map(([low, high], at) => gapOf([low - b.core[at]![1], high - b.core[at]![0]]))
  const most = lowest(a, b, gap)
  const low = a.core[2][0] - b.core[2][1]
  return most === undefined ? undefined : Math.max(0, low - most)
}
