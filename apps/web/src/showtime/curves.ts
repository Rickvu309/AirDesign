import { clamp } from "@/motion/motion"

export { clamp, hump, lerp } from "@/motion/motion"
export const out = (t: number) => 1 - (1 - t) ** 3
export const inout = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
export const back = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2
export const toward = (rate: number, dt: number) => 1 - Math.exp(-dt * rate)

export function smooth(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

export function rand(seed: number): number {
  const value = Math.sin(seed * 127.1 + 3.7) * 43758.5453
  return value - Math.floor(value)
}

export type Spring = { at: number; to: number; speed: number }

export function stepSpring(spring: Spring, stiffness: number, damping: number, dt: number): number {
  const steps = Math.max(1, Math.ceil(dt / 0.008))
  const step = dt / steps
  for (let each = 0; each < steps; each += 1) {
    spring.speed += ((spring.to - spring.at) * stiffness - spring.speed * damping) * step
    spring.at += spring.speed * step
  }
  return spring.at
}
