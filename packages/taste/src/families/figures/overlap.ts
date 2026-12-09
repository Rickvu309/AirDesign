import { figureFacts as f } from "./facts.js"
import type { Bounds, Prism, Range } from "./prisms.js"

type Axis = 0 | 1 | 2
type Core = { readonly name: string; readonly core: Bounds; readonly disk: Axis | undefined; readonly radius: number }

const { slack } = f

function coreOf({ part, bounds, name }: Prism): Core {
  const [[x0, x1], [y0, y1], z] = bounds
  if (part.kind === "box") {
    const r = Math.max(0, Math.min(part.round, (x1 - x0) / 2, (y1 - y0) / 2))
    const core: Bounds = [[x0 + r, x1 - r], [y0 + r, y1 - r], z]
    return { name, core, disk: r > 0 ? 2 : undefined, radius: r }
  }
  const axis: Axis = part.kind === "cylinder" ? 2 : part.axis === "x" ? 0 : 1
  const core = bounds.map((range, at): Range => {
    if (at === axis) return range
    const middle = (range[0] + range[1]) / 2
    return [middle, middle]
  }) as unknown as Bounds
  return { name, core, disk: axis, radius: part.radius }
}

const gapOf = ([low, high]: Range) => Math.max(0, low, -high)
const insideOf = ([low, high]: Range) => Math.min(-low, high)

function shareVolume(a: Core, b: Core): boolean {
  const c = a.core.map(([low, high], at): Range => [low - b.core[at]![1], high - b.core[at]![0]])
  const gap = c.map(gapOf)
  const inside = c.map(insideOf)
  const disks = [a, b].filter((each) => each.disk !== undefined && each.radius > 0)
  const [first, second] = disks
  if (first === undefined) return inside.every((each) => each > slack)
  if (second === undefined || first.disk === second.disk) {
    const normal = first.disk!
    const radius = first.radius + (second?.radius ?? 0)
    const across = gap.filter((_, at) => at !== normal)
    return inside[normal]! > slack && Math.hypot(...across) < radius - slack
  }
  const [n1, n2] = [first.disk!, second.disk!]
  const shared = ([0, 1, 2] as const).find((at) => at !== n1 && at !== n2)!
  const [r1, r2] = [first.radius, second.radius]
  if (gap[n2]! >= r1 - slack || gap[n1]! >= r2 - slack) return false
  return gap[shared]! < Math.sqrt(r1 * r1 - gap[n2]! ** 2) + Math.sqrt(r2 * r2 - gap[n1]! ** 2) - slack
}

export function interlocked(prisms: readonly Prism[], tally: { work: number }): readonly [string, string] | undefined {
  const cores = prisms.map(coreOf)
  const reach = prisms.map(({ bounds }) => bounds)
  for (let i = 0; i < cores.length; i += 1)
    for (let j = i + 1; j < cores.length; j += 1) {
      tally.work += 1
      const apart = reach[i]!.some(
        ([low, high], at) => high <= reach[j]![at]![0] + slack || reach[j]![at]![1] <= low + slack,
      )
      if (!apart && shareVolume(cores[i]!, cores[j]!)) return [cores[i]!.name, cores[j]!.name]
    }
  return undefined
}
