import { Line3, Vector3 } from "three"
import { clamp, smooth } from "../pose/numbers.js"
import type { Arrival, Plan } from "./plan.js"

export const span = (value: number, from: number, to: number): number => clamp((value - from) / (to - from))

export type Box = { readonly left: number; readonly low: number; readonly right: number; readonly high: number }

export type Room = {
  readonly plan: Plan
  readonly half: number
  readonly tall: number
  readonly home: Vector3
  readonly come: number
  readonly stop: number
  readonly sun: Vector3
  readonly glide: readonly Vector3[]
  readonly small: Box | null
}

export const posterFar = 65
const sideways = 0.74

export const awayAt = ({ come, stop }: Pick<Room, "come" | "stop">, time: number): number =>
  (1 - span(time, come, stop)) ** 1.25

export type Along = { readonly u: number; readonly out: number; readonly up: number }

export function along({ half, tall }: Room, { u, out, up }: Along, into: Vector3): Vector3 {
  const wide = half + 1.6
  const deep = Math.min(wide, 7.5)
  const on = Math.max(0, u)
  const before = Math.max(0, -u) * 62
  const angle = 6.05 * on - 0.43
  const grown = 4.14 * on + 0.9 * Math.sin(on * 5 + 1) + out
  const rise = (1.05 * on ** 0.86 + 0.62 * smooth(span(on, 0.5, 1.05)) - 0.6) * tall
  return into.set(
    Math.sin(angle) * (wide + grown) - before * sideways,
    rise + up - before * 0.3,
    Math.cos(angle) * (deep + grown) * 0.92 + before * 0.6,
  )
}

export function enter(arrives: Arrival, half: number, hangs: Vector3, away: number, late: number): Vector3 {
  if (away <= 0) return hangs
  if (arrives === "fall") {
    hangs.y += 62 * away * (1 + 0.5 * late)
    hangs.z += 6 * away * (late - 0.5)
    return hangs
  }
  const share = 1 - Math.min(1, away * (0.94 + 0.06 * late))
  const behind = -Math.min(half, 6) - 1
  return hangs.set(hangs.x * share, hangs.y * share, behind + (hangs.z - behind) * share ** 1.4)
}

export function spaceOf({ half, tall, home, glide, small }: Room) {
  const line = new Line3()
  const foot = new Vector3()
  const front = new Vector3(0, -tall * 0.04, half * 0.9)
  const body = Math.min(half, tall * 0.5) * 0.85
  return {
    blocks: (at: Vector3, size: number): boolean =>
      glide.some((lens, index) => {
        if (lens.distanceTo(at) < size * 1.6 + 1.5) return true
        if (index < 2) return false
        const share = line.set(lens, front).closestPointToPointParameter(at, true)
        return line.at(share, foot).distanceTo(at) < size * 1.05 + body * share
      }),
    hides(at: Vector3, size: number): boolean {
      if (small === null) return false
      const nearer = posterFar / (posterFar - at.z)
      const [x, y, rim] = [(at.x + home.x) * nearer, (at.y + home.y) * nearer, size * 1.1]
      return x > small.left - rim && y > small.low - rim && x < small.right + rim && y < small.high + rim
    },
  }
}
