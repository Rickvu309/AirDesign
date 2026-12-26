import { Color } from "three"
import type { Shot } from "../film.js"
import { clamp } from "../pose/numbers.js"
import { colorsIn, numberIn } from "../stage/props.js"

const pinks = ["rgb(109, 7, 40)", "rgb(232, 88, 122)", "rgb(255, 210, 205)"] as const
const usual = { many: 1900, seed: 5, turn: 6, size: 1, drop: 3 }
const comes = 0.6
const least = { drop: 1.4, after: 0.4 }
const lead = 7.4
const rest = { beats: 7, share: 0.45 }
const follows = 9.5
const bursts = 8 / 17.5
const goes = 7

export type Plan = {
  readonly deep: Color
  readonly mid: Color
  readonly pale: Color
  readonly many: number
  readonly seed: number
  readonly size: number
  readonly turn: number
  readonly lean: number | null
  readonly drop: number
}

export type Beats = {
  readonly come: number
  readonly burst: number
  readonly last: number
  readonly early: number
  readonly late: number
}

function liquidOf(written: readonly string[]): Pick<Plan, "deep" | "mid" | "pale"> {
  const [one, two, three] = written.length === 0 ? pinks : written
  if (two !== undefined && three !== undefined)
    return { deep: new Color(one), mid: new Color(two), pale: new Color(three) }
  const mid = new Color(one)
  return {
    deep: mid.clone().multiplyScalar(0.2),
    mid,
    pale: two === undefined ? mid.clone().lerp(new Color("white"), 0.72) : new Color(two),
  }
}

export function planOf({ set }: Pick<Shot, "set">): Plan {
  const { props = {} } = set ?? {}
  return {
    ...liquidOf(colorsIn(props.colors)),
    many: Math.round(numberIn(props, "many", 200, 2600) ?? usual.many),
    seed: Math.round(numberIn(props, "seed", 0, 9999) ?? usual.seed),
    size: numberIn(props, "size", 0.6, 1.2) ?? usual.size,
    turn: numberIn(props, "turn", -30, 30) ?? usual.turn,
    lean: numberIn(props, "lean", -45, 45),
    drop: usual.drop,
  }
}

export function beatsOf({ beats, set }: Pick<Shot, "beats" | "set">): Beats {
  const { props = {} } = set ?? {}
  const come = Math.min(comes, beats * 0.1)
  const soonest = come + least.drop
  const latest = Math.max(soonest, beats - Math.min(rest.beats, beats * rest.share))
  const burst = clamp(numberIn(props, "burst", 0, beats) ?? Math.round(beats * bursts), soonest, latest)
  const late = clamp((beats - burst) / follows)
  const usualLast = beats > 12 ? Math.floor(burst + goes * late) : burst + goes * late
  const last = numberIn(props, "last", burst + least.after, Math.max(burst + least.after, beats)) ?? usualLast
  return { come, burst, last, early: clamp((burst - come) / lead), late }
}
