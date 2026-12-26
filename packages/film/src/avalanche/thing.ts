import { Matrix4 } from "three"
import { beatsIn, type Film, framesIn, type Shot } from "../film.js"
import type { Solid } from "../photo/solid.js"
import { clamp } from "../pose/numbers.js"

const radius = 0.25
const longest = 1.45
const gaps = [1, 0.5, 0.25, 0.25, 0.125, 0.125, 0.125, 0.125, 0.125]
const rest = 0.3
const whole = 1 + gaps.reduce((sum, gap) => sum + gap, 0)
const paces = [3, 2, 1, 0.5]
const least = { fall: 1.7, wave: 0.5 }
const longestFall = 2.4

export type Thing = {
  readonly radius: number
  readonly size: number
  readonly width: number
  readonly height: number
  readonly deep: number
  readonly centred: Matrix4
}

export function thingOf({ box: { min, max } }: Pick<Solid, "box">): Thing {
  const [width, height] = [max.x - min.x, max.y - min.y]
  const size = Math.min((2 * radius) / Math.sqrt(width * height), (2 * radius * longest) / Math.max(width, height))
  const centred = new Matrix4().makeTranslation(-(max.x + min.x) / 2, -(max.y + min.y) / 2, 0)
  return { radius, size, width: width * size, height: height * size, deep: max.z * size, centred }
}

function splitsBy(last: number, pace: number): number[] {
  const splits: number[] = []
  for (let at = pace; at <= last && splits.length <= gaps.length; at += gaps[splits.length - 1]! * pace) splits.push(at)
  return splits
}

export type Beats = { readonly splits: readonly number[]; readonly wave: number; readonly second: number }

export function beatsOf({ beats }: Shot, tempo: Pick<Film, "bpm" | "fps">): Beats {
  const second = tempo.bpm / 60
  const fall = clamp((beats / second) * 0.47, least.fall, longestFall) * second
  const asked = Math.max(least.wave, Math.floor((beats - fall) * 2) / 2)
  const wave = beatsIn(tempo, Math.round(framesIn(tempo, asked)))
  const last = wave - rest
  const pace = paces.find((each) => each * whole <= last) ?? paces.at(-1)!
  const splits = splitsBy(last, pace)
  return { splits, wave, second }
}
