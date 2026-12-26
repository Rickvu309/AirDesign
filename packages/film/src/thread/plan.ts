import type { Shot } from "../film.js"
import { clamp } from "../pose/numbers.js"
import { colorsIn, numberIn, spotIn } from "../stage/props.js"

const reds = ["rgb(196, 42, 30)", "rgb(174, 32, 27)", "rgb(207, 61, 40)", "rgb(140, 22, 19)"]
const laceInk = "rgb(243, 240, 234)"
const usual = { many: 470, wide: 0.62, seed: 3, turn: -3, size: 1 }
const parting = [0, 1, 2, 3, 3.5, 4, 4.25, 4.5, 4.75, 5]
const lead = 5.5
const comes = 10.5 / 19
const pulls = 5.5 / 8.5
const shortest = { before: 1.5, after: 1, last: 0.25 }
const quarters = 4

type Spot = readonly [number, number]
export type Lacing = { readonly color: string; readonly from: Spot; readonly to: Spot }

export type Plan = {
  readonly colors: readonly string[]
  readonly many: number
  readonly wide: number
  readonly seed: number
  readonly size: number
  readonly turn: number
  readonly lean: number | null
  readonly lace: Lacing | null
}

export type Beats = {
  readonly parts: readonly number[]
  readonly first: number
  readonly through: number
  readonly pull: number
  readonly early: number
  readonly late: number
}

export function planOf({ set }: Pick<Shot, "set">): Plan {
  const { props = {} } = set ?? {}
  const colors = colorsIn(props.colors)
  const [from, to] = [spotIn(props, "laceFrom"), spotIn(props, "laceTo")]
  return {
    colors: colors.length > 0 ? colors : reds,
    many: Math.round(numberIn(props, "many", 80, 600) ?? usual.many),
    wide: numberIn(props, "wide", 0.3, 1.4) ?? usual.wide,
    seed: Math.round(numberIn(props, "seed", 0, 9999) ?? usual.seed),
    size: numberIn(props, "size", 0.6, 1.3) ?? usual.size,
    turn: numberIn(props, "turn", -30, 30) ?? usual.turn,
    lean: numberIn(props, "lean", -90, 90),
    lace: from === null || to === null ? null : { color: colorsIn(props.lace)[0] ?? laceInk, from, to },
  }
}

export function beatsOf({ beats, set }: Pick<Shot, "beats" | "set">): Beats {
  const { props = {} } = set ?? {}
  const through =
    numberIn(props, "through", shortest.before, Math.max(shortest.before, beats - 2 * shortest.after)) ??
    Math.max(1, Math.round(beats * comes * 2) / 2)
  const latest = Math.max(through + shortest.last, beats - 0.5)
  const pull =
    numberIn(props, "pull", Math.min(through + shortest.after, latest), latest) ??
    through + Math.min(lead, (beats - through) * pulls)
  const early = clamp((through * 0.55) / lead)
  const starts = through - lead * early
  const first = early < 0.5 ? starts : Math.floor(starts)
  const counted = (beat: number) => (early < 0.5 ? beat : Math.floor(beat * quarters) / quarters)
  return {
    parts: parting.map((beat) => counted(first + beat * early)),
    first,
    through,
    pull,
    early,
    late: clamp((pull - through) / lead),
  }
}
