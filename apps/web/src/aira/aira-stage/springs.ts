import { clamp, lerp } from "@/motion/motion"

export const fullTurn = Math.PI * 2
export const quarterTurn = Math.PI / 2
export const stepTime = 1 / 120

export const smooth = (part: number) => part * part * (3 - 2 * part)
export const easeOutCubic = (part: number) => 1 - (1 - part) ** 3

export type Spring = { at: number; speed: number }
export const spring = (at = 0): Spring => ({ at, speed: 0 })

export function pull(it: Spring, to: number, beats: number, damping: number, dt: number) {
  const rate = beats * fullTurn
  it.speed += ((to - it.at) * rate * rate - 2 * damping * rate * it.speed) * dt
  it.at += it.speed * dt
}

export const approach = (from: number, to: number, rate: number, dt: number) => lerp(from, to, 1 - Math.exp(-dt * rate))

export const limit = (value: number, most: number) => clamp(value, -most, most)
