import { Matrix4, Vector3 } from "three"
import { clamp, radians } from "../pose/numbers.js"
import type { Plan } from "./plan.js"

const pull = 9.8
const hovers = 1.4
const waits = 0.5
const arrives = 1.3
const bounceHigh = 0.012
const bounceLong = 0.2
const wobble = 1.1

export type Falling = { readonly high: number; readonly ahead: number; readonly lean: number; readonly turn: number }
export const standing: Falling = { high: 0, ahead: 0, lean: 0, turn: 0 }

export function fallenAt(since: number, metre: number, tall: number): Falling {
  if (since < 0) {
    const left = -since
    const top = (hovers * tall) / metre + Math.min(1, tall / metre)
    const long = Math.sqrt((2 * top) / pull)
    const falling = Math.min(left, long)
    const early = Math.min(2, left - falling)
    return {
      high: pull * falling * (long - falling / 2) * metre,
      ahead: (waits + arrives * early * early) * tall,
      lean: wobble * 0.8 * clamp(left * 2),
      turn: -5 * falling,
    }
  }
  const hop = clamp(since / bounceLong)
  const swing = Math.exp(-since * 4.2) * Math.sin(since * 15)
  return { high: 4 * hop * (1 - hop) * bounceHigh * tall, ahead: 0, lean: wobble * swing, turn: 0 }
}

export function turnedAt(beat: number, turns: Plan["turns"]): number {
  if (turns === null) return 0
  const share = clamp((beat - turns.from) / turns.beats)
  return turns.degrees * (1 - share * share * (3 - 2 * share))
}

const lesser = (a: number, b: number) => (a * b) / Math.max(1e-9, (a ** 4 + b ** 4) ** 0.25)

export function liftedBy(sun: Vector3, { high, ahead }: Falling): Vector3 {
  const flat = Math.hypot(sun.x, sun.z)
  const cast = (high * flat) / sun.y
  const aside = flat > 0 ? (cast - lesser(cast, ahead)) / flat : 0
  return new Vector3(sun.x * aside, high, sun.z * aside)
}

export function placedAt(place: Matrix4, spot: Vector3, along: Vector3, sun: Vector3, falling: Falling): Matrix4 {
  const { high, lean, turn } = falling
  if (high === 0 && lean === 0 && turn === 0) return place
  const forward = new Vector3(-along.z, 0, along.x)
  return new Matrix4()
    .makeTranslation(liftedBy(sun, falling).add(spot))
    .multiply(new Matrix4().makeRotationAxis(forward, lean * radians))
    .multiply(new Matrix4().makeRotationY(turn * radians))
    .multiply(new Matrix4().makeTranslation(-spot.x, -spot.y, -spot.z))
    .multiply(place)
}
