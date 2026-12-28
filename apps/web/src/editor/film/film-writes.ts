import * as doom from "@airdesign/doom"
import { type FilmCut, isPhotoCut, type PhotoCut } from "@/film-read/read-film"
import { lastingWrites, longestOf, type Room, roomNow, type ShotAsMade, shotMemory } from "../film-time/index"

export const bounded = ({ min, max }: { readonly min: number; readonly max: number }, value: number) =>
  Math.min(max, Math.max(min, value))

type Take = {
  readonly beats: number
  readonly actors: readonly { readonly at: number }[]
  readonly freeze?: number
  readonly thaw?: number
}
const tail = 1
const quickest = 1.5
const halves = (beats: number) => Math.ceil(beats * 2 - 1e-3) / 2
const tidy = (value: number) => Math.round(value * 1000) / 1000
const lastIn = ({ actors, freeze = 0, thaw = 0 }: Take) => Math.max(freeze, thaw, ...actors.map(({ at }) => at))
const standsIn = (take: Take) => Math.min(tail, Math.max(0, take.beats - lastIn(take)))

const photoOf = (cut: PhotoCut, { seen }: ShotAsMade): doom.FilmShot =>
  (doom.propOf(
    seen.find(({ id }) => id === cut.frame),
    "origin",
  )?.props as doom.FilmShot | undefined) ?? cut.kept

function photoRoom(shot: doom.FilmShot, bpm: number): Room {
  const { beats, word } = shot
  const [last, stands] = [lastIn(shot), standsIn(shot)]
  const words = word.text.split(/\s+/u).filter(Boolean).length
  const read = words < 3 ? 0 : ((0.2 + words * 0.2) * bpm) / 60
  const least = Math.min(beats, halves(Math.max(tail, read, last / quickest + stands)))
  return { beats, least, still: Math.max(0, beats - Math.max(least, last + stands)) }
}

const flatRoom = ({ times }: ShotAsMade, beats: number): Room =>
  times === undefined ? { beats, least: beats, still: 0 } : roomNow(times, beats)
export function roomIn(cut: FilmCut, asMade: ShotAsMade, bpm: number): Room {
  const { beats } = cut.shot
  if (isPhotoCut(cut)) return roomNow(photoRoom(photoOf(cut, asMade), bpm), beats)
  return flatRoom(asMade, beats)
}
export const lengthLimits = ({ least, beats }: Room) => ({ min: least, max: longestOf(beats) })

export const shotWrites = ({ frame, origin, kept }: PhotoCut, props: doom.FilmShot): readonly doom.Write[] =>
  doom.sameValue(kept, props) ? [] : [{ node: frame, prop: "origin", value: { ...origin, props } }]

export function lasting<Each extends Take>(take: Each, beats: number): Each {
  if (take.beats === beats) return take
  const [last, room] = [lastIn(take), Math.max(0, beats - standsIn(take))]
  const rate = last > room ? room / last : 1
  return {
    ...take,
    beats,
    actors: take.actors.map((actor) => ({ ...actor, at: tidy(actor.at * rate) })),
    ...(take.freeze === undefined ? {} : { freeze: tidy(take.freeze * rate) }),
    ...(take.thaw === undefined ? {} : { thaw: tidy(take.thaw * rate) }),
  }
}

export function lastingAs(cut: PhotoCut, asMade: ShotAsMade, beats: number): PhotoCut["shot"] {
  const { actors, freeze, thaw } = lasting(photoOf(cut, asMade), beats)
  return {
    ...cut.shot,
    beats,
    actors: cut.shot.actors.map((actor, at) => ({ ...actor, at: actors[at]?.at ?? actor.at })) as never,
    ...(freeze === undefined ? {} : { freeze }),
    ...(thaw === undefined ? {} : { thaw }),
  }
}

export function lengthWrites(
  view: doom.Doom,
  cut: FilmCut,
  wanted: number,
  asMade: ShotAsMade = shotMemory().asMade(view, cut.slide, undefined),
): readonly doom.Write[] {
  const limits = isPhotoCut(cut)
    ? { min: 0.5, max: longestOf(cut.kept.beats) }
    : lengthLimits(flatRoom(asMade, cut.shot.beats))
  const beats = bounded(limits, Math.round(wanted * 2) / 2)
  if (beats === cut.shot.beats) return []
  if (isPhotoCut(cut)) return shotWrites(cut, lasting(photoOf(cut, asMade), beats))
  return lastingWrites(view, cut.slide, asMade, beats)
}
