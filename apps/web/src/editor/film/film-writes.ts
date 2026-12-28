import * as doom from "@airdesign/doom"
import { type FilmCut, isPhotoCut, type PhotoCut } from "@/film-read/read-film"
import { lastingWrites, longestOf, type Room, type Times } from "../film-time/index"

export const bounded = ({ min, max }: { readonly min: number; readonly max: number }, value: number) =>
  Math.min(max, Math.max(min, value))

export function roomIn(cut: FilmCut, times: Times[number]): Room {
  const { beats } = cut.shot
  if (times !== undefined && times.beats === beats) return times
  const least = isPhotoCut(cut) ? Math.min(1, beats) : beats
  return { beats, least, still: beats - least }
}
export const lengthLimits = ({ least, beats }: Room) => ({ min: least, max: longestOf(beats) })

export const shotWrites = ({ frame, origin, kept }: PhotoCut, props: doom.FilmShot): readonly doom.Write[] =>
  doom.sameValue(kept, props) ? [] : [{ node: frame, prop: "origin", value: { ...origin, props } }]

export function lasting<Take extends Omit<doom.FilmShot, "takes">>(take: Take, beats: number): Take {
  if (take.beats === beats) return take
  const kept = {
    ...take,
    beats,
    actors: take.actors.map((actor) => ({ ...actor, at: Math.min(actor.at, beats) })),
    ...(take.freeze === undefined ? {} : { freeze: Math.min(take.freeze, beats) }),
  }
  if (kept.thaw !== undefined && kept.thaw >= beats) Reflect.deleteProperty(kept, "thaw")
  return kept
}

export function lengthWrites(
  view: doom.Doom,
  cut: FilmCut,
  wanted: number,
  times?: Times[number],
): readonly doom.Write[] {
  if (isPhotoCut(cut))
    return shotWrites(cut, lasting(cut.kept, bounded({ min: 0.5, max: longestOf(cut.kept.beats) }, wanted)))
  return lastingWrites(view, cut, times, bounded(lengthLimits(roomIn(cut, times)), Math.round(wanted * 2) / 2))
}
