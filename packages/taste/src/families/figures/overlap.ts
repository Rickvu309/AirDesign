import { figureFacts as f } from "./facts.js"
import { type Core, coreOf, gapOf } from "./contact.js"
import type { Prism, Range } from "./prisms.js"

const { slack } = f

const insideOf = ([low, high]: Range) => Math.min(-low, high)

export function shareVolume(a: Core, b: Core): boolean {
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

export function interlocked(prisms: readonly Prism[], tally: { work: number }): readonly [number, number] | undefined {
  const cores = prisms.map(coreOf)
  const reach = prisms.map(({ bounds }) => bounds)
  for (let i = 0; i < cores.length; i += 1)
    for (let j = i + 1; j < cores.length; j += 1) {
      tally.work += 1
      const apart = reach[i]!.some(
        ([low, high], at) => high <= reach[j]![at]![0] + slack || reach[j]![at]![1] <= low + slack,
      )
      if (!apart && shareVolume(cores[i]!, cores[j]!)) return [i, j]
    }
  return undefined
}
