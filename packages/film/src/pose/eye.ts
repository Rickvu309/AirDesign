import { Vector3 } from "three"
import type { CameraFrame, Shot } from "../film.js"
import { clamp, mix, radians } from "./numbers.js"
import { standsUp } from "./pose.js"
import { eased, landingOf } from "./timing.js"

export type Eye = {
  readonly at: Vector3
  readonly look: Vector3
  readonly up: Vector3
  readonly degrees: number
  readonly focus: number
  readonly step: number
}

const swings: ReadonlySet<keyof CameraFrame> = new Set(["az", "x", "y", "roll"])
const crowded = new Set(["wall", "tunnel", "rain"])

function stepBack({ actors: [lead] }: Shot, ratio: number): number {
  if (crowded.has(lead.clone.how)) return 1
  const fit = ratio >= 1.7 ? 1 : ratio >= 0.95 ? 1.02 : 1.2
  return lead.clone.how === "word" ? fit * 1.08 : fit
}

function viewDegrees(mm: number, ratio: number): number {
  const down = 18 / mm / (16 / 9)
  if (ratio >= 1.7) return (2 * Math.atan(down)) / radians
  return ((2 * Math.atan((down * (16 / 9)) / Math.max(ratio, 0.92))) / radians) * (ratio < 1 ? 1 : 0.92)
}

export function eyeOf(shot: Shot, beat: number, ratio: number, high: number): Eye {
  const { from, to, ease } = shot.camera
  const t = eased(ease, clamp(beat / shot.beats))
  const value = (key: keyof CameraFrame) => mix(from[key], to[key], swings.has(key) ? t : Math.min(1, t))
  const [lead] = shot.actors
  const land = landingOf({ move: lead.move, beats: Math.max(0.25, shot.beats - lead.at) })
  const lands = land === null || lead.at + land > (shot.freeze ?? shot.beats) ? Infinity : lead.at + land
  const past = beat - lands
  const jolt = past >= 0 ? Math.exp(-past * 5.5) * 0.01 * value("far") : 0
  const step = stepBack(shot, ratio)
  const alone = shot.floor && lead.clone.how === "one" && !standsUp(shot)
  const lift = alone ? Math.max(0, high - 1.05) * 0.5 : 0
  const az = value("az") * radians
  const el = value("el") * radians
  const far = value("far") * step
  const away = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  const look = new Vector3(value("x") + jolt * Math.sin(beat * 61), value("y") + lift + jolt * Math.cos(beat * 47), 0)
  const at = away.clone().multiplyScalar(far).add(look)
  if (far < 1.5) look.copy(at).addScaledVector(away, -1.5)
  const forward = look.clone().sub(at).normalize()
  const up = new Vector3(0, 1, 0)
  if (Math.abs(forward.y) > 0.985)
    up.set(Math.sin(az) * Math.sign(forward.y), 0, Math.cos(az) * Math.sign(forward.y)).normalize()
  up.applyAxisAngle(forward, value("roll") * radians)
  return { at, look, up, degrees: viewDegrees(value("mm"), ratio), focus: Math.max(3, far), step }
}
