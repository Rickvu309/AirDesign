import type { Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { stepOnLine } from "../labels/index.js"

export type WalkStep = {
  readonly from: string
  readonly to: string
  readonly number: number
  readonly action: string
  readonly protocol: string
}

export type Leg = {
  readonly x: number
  readonly end: number
  readonly from: number
  readonly to: number
}

type KeyFor = (name: string) => string

export const stepLines = "{sizing.zoneService.stepLines}"

export function inLines(words: string, most: number): string {
  const each = words.trim().split(/\s+/u)
  if (most < 2 || each.length < 2) return words.trim()
  const half = words.trim().length / 2
  let split = 1
  for (let at = 1; at < each.length; at += 1)
    if (Math.abs(each.slice(0, at).join(" ").length - half) < Math.abs(each.slice(0, split).join(" ").length - half))
      split = at
  return `${each.slice(0, split).join(" ")}\n${each.slice(split).join(" ")}`
}

export function walkMarks(
  steps: readonly WalkStep[],
  legs: ReadonlyMap<string, Leg>,
  top: number,
  keyFor: KeyFor,
  kit: Kit,
): { readonly links: ReadonlySet<string>; readonly marks: readonly Child[] } {
  const links = new Set<string>()
  const counted = new Map<string, number>()
  const pitch = kit.number("{part.marker-number.step}") + 2 * kit.number("{part.marker-number.step.ring}")
  const marks = steps.flatMap(({ from, to, number, action, protocol }) => {
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const leg = legs.get(name)
    if (leg === undefined) return []
    links.add(name)
    const nth = counted.get(name) ?? 0
    counted.set(name, nth + 1)
    const upright = Math.abs(leg.to - leg.from) >= pitch + 2 * kit.number("{space.100}")
    const toward = Math.sign(leg.end - leg.x) || 1
    const shift = nth * pitch
    return stepOnLine(kit, {
      name: `Step ${String(number)}`,
      number,
      at: upright
        ? { x: leg.x, y: top + (leg.from + leg.to) / 2 + shift * Math.sign(leg.to - leg.from) }
        : { x: (leg.from === leg.to ? leg.x : (leg.x + leg.end) / 2) + shift * toward, y: top + leg.to },
      leg: upright ? "upright" : "level",
      open: toward > 0 ? "right" : "left",
      action,
      protocol,
    })
  })
  return { links, marks }
}
