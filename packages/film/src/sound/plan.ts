import { clamp } from "../pose/numbers.js"
import type { Heard, Moment } from "./heard.js"

export type Bar = {
  readonly at: number
  readonly beats: number
  readonly shot: Moment
  readonly chord: number
  readonly energy: number
  readonly kind: "groove" | "build" | "final"
  readonly fresh: boolean
  readonly phase: number
  readonly turn: boolean
}
type Hush = { readonly from: number; readonly to: number }
export type Plan = {
  readonly bars: readonly Bar[]
  readonly hushes: readonly Hush[]
  readonly lands: readonly number[]
  readonly final: number
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6
const ringing = 1.7
const allOver = 65
const longestEnding = 12

type Point = { readonly at: number; readonly shot: Moment; readonly hard: boolean }

function finalOf({ shots, bpm }: Heard): number {
  const last = shots.at(-1) ?? shots[0]
  if (last.landing !== null) return last.from + last.landing
  const named = last.cues?.find(({ sound }) => sound === "name")
  if (named !== undefined && last.beats - named.at <= longestEnding) return last.from + Math.max(0, named.at)
  return last.from + Math.max(0, Math.floor((last.beats - (ringing * bpm) / 60) / 4) * 4)
}

function pointsOf({ shots }: Heard, final: number): readonly Point[] {
  const points = shots.flatMap((shot): Point[] => {
    const { from: at, landing } = shot
    if (landing === null || landing === 0) return [{ at, shot, hard: landing === 0 }]
    return [
      { at, shot, hard: false },
      { at: at + landing, shot, hard: true },
    ]
  })
  return [...points.filter(({ at }) => at < final - 1e-6), { at: final, shot: shots.at(-1) ?? shots[0], hard: true }]
}

function hushesOf({ shots }: Heard): readonly Hush[] {
  return shots.flatMap(({ from, landing }) => {
    if (landing === null || from + landing === 0) return []
    return [{ from: Math.max(0, from + landing - 0.5), to: from + landing }]
  })
}

function energyOf(shot: Moment, at: number, final: number, dropped: boolean): number {
  if (shot.from === 0) return 0.08
  const crowd = clamp(Math.log2(1 + shot.many) / Math.log2(allOver))
  const rising = clamp(0.14 + (0.86 * at) / Math.max(1, final * 0.62) + 0.18 * (crowd - 0.4))
  const energy = dropped ? Math.max(rising, 0.86) : rising
  const calm = shot.sound === "breath" || (shot.gesture === "still" && shot.many <= 1)
  return calm ? energy * 0.5 : energy
}

export function planOf(film: Heard): Plan {
  const final = finalOf(film)
  const points = pointsOf(film, final)
  const bars: Bar[] = []
  let anchor = 0
  let chord = -1
  let dropped = false
  for (const [index, { at, shot, hard }] of points.entries()) {
    if (near(at, final)) {
      const beats = film.end - at
      bars.push({ at, beats, shot, chord: 0, energy: 1, kind: "final", fresh: true, phase: 0, turn: false })
      break
    }
    const stop = points[index + 1]?.at ?? film.end
    if (hard && at > 0) {
      chord = -1
      dropped = dropped || at > film.end * 0.25
    }
    let phase = (at - anchor) % 4
    if (near(phase, 4)) phase = 0
    if (hard || !(near(phase, 2) || near(phase, 0))) {
      anchor = at
      phase = 0
    }
    const { landing } = shot
    const climbs = shot.gesture === "gather" && landing !== null && landing >= 1.5 && at < shot.from + landing - 1e-6
    const energy = energyOf(shot, at, final, dropped)
    for (let beat = at; beat < stop - 1e-6; phase = 0) {
      const beats = Math.min(4 - phase, stop - beat)
      if (near(phase, 0) || chord < 0) chord = (chord + 1) % 4
      const [kind, fresh, turn] = [climbs ? "build" : "groove", beat === at, beat + beats >= stop - 1e-6] as const
      bars.push({ at: beat, beats, shot, chord, energy, kind, fresh, phase, turn })
      beat += beats
    }
  }
  const leaning = bars.map((bar, index): Bar => {
    const next = bars[index + 1]
    const leans = next?.kind === "final" || (bar.kind === "build" && next !== undefined && next.kind !== "build")
    return leans ? { ...bar, chord: 3 } : bar
  })
  const lands = film.shots.flatMap(({ from, landing }) => (landing === null ? [] : [from + landing]))
  return { bars: leaning, hushes: hushesOf(film), lands, final }
}

export function diceOf(seed: string): () => number {
  let state = 2166136261
  for (let index = 0; index < seed.length; index++) state = Math.imul(state ^ seed.charCodeAt(index), 16777619)
  const roll = () => {
    state = (state + 0x6d2b79f5) | 0
    let turned = Math.imul(state ^ (state >>> 15), 1 | state)
    turned = (turned + Math.imul(turned ^ (turned >>> 7), 61 | turned)) ^ turned
    return ((turned ^ (turned >>> 14)) >>> 0) / 4294967296
  }
  roll()
  return roll
}
