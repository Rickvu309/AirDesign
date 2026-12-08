import { fixedFacts } from "../fixed-facts.js"

const rules = { precision: fixedFacts.pathRoundingScale, halfStart: fixedFacts.halfArcStartTurn }

const half = 1 / 2

const turn = Math.PI * 2

export const turns = ["full", "half"] as const

export type Turn = (typeof turns)[number]

const circles = {
  full: { start: 0, sweep: 1, rx: half, ry: half, cy: half },
  half: { start: rules.halfStart, sweep: half, rx: half, ry: 1, cy: 1 },
} as const

const fixed = (value: number) => String(Math.round(value * rules.precision) / rules.precision)

export function pointOn(on: Turn, share: number, ring: number): string {
  const { start, sweep, rx, ry, cy } = circles[on]
  const angle = (start + share * sweep) * turn
  const across = rx * ring
  const down = ry * ring
  return `${fixed(half + across * Math.sin(angle))} ${fixed(cy - down * Math.cos(angle))}`
}

export function wedge(from: number, to: number, hole: number, on: Turn = "full"): string {
  const { sweep, rx, ry, cy } = circles[on]
  const large = (to - from) * sweep > half ? 1 : 0
  const arc = (ring: number, clockwise: 0 | 1, share: number, long = large) =>
    `A${fixed(rx * ring)} ${fixed(ry * ring)} 0 ${String(long)} ${String(clockwise)} ${pointOn(on, share, ring)}`
  if (on === "full" && from === 0 && to === 1) {
    const loop = (ring: number, clockwise: 0 | 1) =>
      `M${pointOn(on, 0, ring)} ${arc(ring, clockwise, half, 0)} ${arc(ring, clockwise, 1, 0)} Z`
    return hole === 0 ? loop(1, 1) : `${loop(1, 1)} ${loop(hole, 0)}`
  }
  if (hole === 0) return `M${fixed(half)} ${fixed(cy)} L${pointOn(on, from, 1)} ${arc(1, 1, to)} Z`
  return `M${pointOn(on, from, 1)} ${arc(1, 1, to)} L${pointOn(on, to, hole)} ${arc(hole, 0, from)} Z`
}
