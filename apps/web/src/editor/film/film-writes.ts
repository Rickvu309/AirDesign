import * as doom from "@airdesign/doom"
import { type FilmCut, isPhotoCut, type PhotoCut } from "@/film-read/read-film"

export const tempoLimits = { min: 60, max: 190 } as const
const beatLimits = { min: 0.5, max: 64 } as const

export const bounded = ({ min, max }: { readonly min: number; readonly max: number }, value: number) =>
  Math.min(max, Math.max(min, value))

export const lengthLimits = ({ shot: { beats } }: FilmCut) => ({ ...beatLimits, min: Math.min(1, beats) })

export function tempoWrites(view: doom.Doom, bpm: number): readonly doom.Write[] {
  const deck = doom.deckNode(view)
  return deck === undefined ? [] : [{ node: deck.id, prop: doom.filmWriteKey("bpm"), value: bounded(tempoLimits, bpm) }]
}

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

export function lengthWrites(view: doom.Doom, cut: FilmCut, wanted: number): readonly doom.Write[] {
  if (isPhotoCut(cut)) return shotWrites(cut, lasting(cut.kept, bounded(beatLimits, wanted)))
  const beats = bounded(beatLimits, Math.round(wanted * 2) / 2)
  const timing = doom.propOf(view.nodes.get(cut.slide), "timing")
  if (timing === undefined || timing.beats === beats) return []
  return [{ node: cut.slide, prop: "timing", value: { ...timing, beats } }]
}
