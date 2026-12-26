import { Vector3 } from "three"
import { clamp, mix, radians } from "../pose/numbers.js"
import type { Sight } from "./flight.js"

const stride = 1.9
const strolling = 1.3
const heard = 0.05
const late = 0.42
const calm = 9
const hunting = 0.55
const waves = [
  [0.31, 0.5],
  [0.73, 0.32],
  [1.57, 0.14],
  [3.9, 0.05],
] as const

const drift = (time: number, seed: number) =>
  waves.reduce((sum, [rate, much], at) => sum + much * Math.sin(2 * Math.PI * rate * time + seed * (at + 1.7)), 0)

const softly = (share: number) => {
  const t = clamp(share)
  return t * t * (3 - 2 * t)
}

type Held = { readonly time: number; readonly since: number; readonly speed: number; readonly much: number }

export function heldBy({ eye, look, mm }: Sight, metre: number, { time, since, speed, much }: Held) {
  const steps = 2 * Math.PI * stride * time
  const walk = clamp(speed / strolling)
  const struck = since > heard && since < calm ? Math.exp(-(since - heard) * 6) : 0
  const shaken = (rate: number) => (struck === 0 ? 0 : struck * Math.sin((since - heard) * rate))
  const shake = shaken(47)
  const yaw = 0.42 * drift(time, 1) + 0.22 * walk * Math.sin(steps / 2) + 0.35 * shake
  const pitch = 0.36 * drift(time, 4) + 0.2 * walk * Math.sin(steps + 1) - 1.1 * shake
  const roll = 0.5 * drift(time * 0.8, 7) + 0.45 * walk * Math.cos(steps / 2) + 0.7 * shaken(31)
  const forward = look.clone().sub(eye)
  const flat = new Vector3(-forward.z, 0, forward.x).normalize()
  const up = new Vector3(0, 1, 0)
  forward.applyAxisAngle(up, yaw * much * radians).applyAxisAngle(flat, pitch * much * radians)
  const at = eye
    .clone()
    .addScaledVector(flat, (0.012 * drift(time, 9) + 0.02 * walk * Math.sin(steps / 2 + 0.6)) * much * metre)
    .addScaledVector(up, (0.01 * drift(time, 12) + 0.018 * walk * Math.sin(steps)) * much * metre)
  up.applyAxisAngle(forward.clone().normalize(), roll * much * radians)
  return { eye: at, look: at.clone().add(forward), mm, up }
}

export function focusedAt(before: number, after: number, since: number): number {
  const share = (since - late) / hunting
  if (share <= 0) return before
  if (share >= 1) return after
  const past = after * (after < before ? 0.8 : 1.25)
  return share < 0.55 ? mix(before, past, softly(share / 0.55)) : mix(past, after, softly((share - 0.55) / 0.45))
}

export function exposedAt(time: number, since: number, much: number): number {
  const waking = 0.22 * Math.exp(-time * 2.6)
  const settling = since < 0 ? 0.05 * softly(1 + since / 0.6) : 0.05 * Math.exp(-since * 3) - 0.09 * swell(since)
  return 1 + (waking + settling) * much
}

const swell = (since: number) => softly(since / 0.35) * Math.exp(-Math.max(0, since - 0.35) * 2.4)

export const hunted = (since: number): number =>
  softly(since / 0.25) * (1 - softly((since - late - hunting * 0.6) / (hunting * 0.6)))
