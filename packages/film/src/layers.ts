import type { Doom, NodeId, Resolved, Timing } from "@airdesign/doom"
import { type Moment, momentsIn } from "./flat/pace/moments.js"
import { placesIn } from "./flat/see/places.js"
import { pullsOf } from "./flat/pace/pull.js"
import { paceOf } from "./flat/pace/pace.js"
import type { Stretch } from "./flat/pace/clock.js"
import { type Lost, lostIn } from "./flat/see/lands.js"
import { directedOf, ringsIn, type Staged, stagedOf } from "./flat/see/staged.js"
import type { FlatShot } from "./flat/shot.js"
import { type Directed, type Plan, planOf } from "./flat/plan/plan.js"

export { filmPicture } from "./film-picture.js"
export { foundIn } from "./flat/found.js"
export type { Lost }
export { changeSeenAt, momentIn } from "./flat/moment.js"

export type LayersRead = {
  readonly directed: Directed
  readonly shot: FlatShot
  readonly spans: Plan["spans"]
  readonly looks: Plan["looks"]
  readonly rings: boolean
}

export function layersShot(
  fold: Doom,
  slide: NodeId,
  layers: readonly Resolved[],
  before?: Pick<LayersRead, "directed">,
  closing = false,
): LayersRead | undefined {
  const directed = directedOf(fold, slide, layers)
  if (directed === undefined) return undefined
  const { shot, spans, looks } = planOf(directed, before?.directed, closing)
  return { directed, shot, spans, looks, rings: ringsIn(directed) }
}

export type ShotTimes = ReturnType<typeof paceOf> & {
  readonly paced: (beats: number, before: Directed | undefined) => Pick<LayersRead, "directed" | "shot">
  readonly stirs: readonly Stretch[]
  readonly moments: readonly (Moment & { readonly line: Stretch })[]
  readonly pulled: ReturnType<typeof pullsOf>["pulled"]
}

function timesOf(staged: Staged, bpm: number, closing: boolean, stored: Timing | undefined): ShotTimes {
  const { directed } = staged
  const places = placesIn({ shot: staged.plan.shot, kept: {} })
  const pulls = pullsOf(staged, places, { bpm, closing }, staged.before?.directed)
  const pace = paceOf(staged, bpm, closing, stored ?? directed.timing)
  return {
    ...pace,
    stirs: staged.stirs,
    moments: momentsIn(staged).map((moment) => ({ ...moment, line: pulls.lineFor(moment.parts) })),
    pulled: pulls.pulled,
    paced: (beats, before) => {
      const { motion, timing } = pace.retimed(beats)
      const unseen = directed.unseen && { unseen: motion(directed.unseen) }
      const made = { ...directed, ...unseen, motion: motion(directed.motion), timing: timing(directed.timing) }
      return { directed: made, shot: planOf(made, before, closing).shot }
    },
  }
}

export const timesIn = (
  film: readonly (Directed | undefined)[],
  bpm: number,
  stored: readonly (Timing | undefined)[] = [],
): readonly (ShotTimes | undefined)[] =>
  stagedOf(film, bpm).map((staged, at) => staged && timesOf(staged, bpm, at === film.length - 1, stored[at]))

type Film = readonly (Directed | undefined)[]

export function lostAt(was: Film, now: Film, at: number, bpm: number, moved: ReadonlySet<string>): Lost | null {
  const [before, later] = [stagedOf(was, bpm)[at], stagedOf(now, bpm)[at]]
  return before === undefined || later === undefined ? null : lostIn(before, later, bpm, moved)
}
