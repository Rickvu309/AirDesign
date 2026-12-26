import * as doom from "@airdesign/doom"
import type { FilmCut } from "./read-film"

export const tempoLimits = { min: 60, max: 190 } as const
const beatLimits = { min: 0.5, max: 64 } as const

export const bounded = ({ min, max }: { readonly min: number; readonly max: number }, value: number) =>
  Math.min(max, Math.max(min, value))

export const lengthLimits = ({ kept }: Pick<FilmCut, "kept">) => ({ ...beatLimits, min: Math.min(1, kept.beats) })

export function tempoWrites(view: doom.Doom, bpm: number): readonly doom.Write[] {
  const deck = doom.deckNode(view)
  return deck === undefined ? [] : [{ node: deck.id, prop: doom.filmWriteKey("bpm"), value: bounded(tempoLimits, bpm) }]
}

export const shotWrites = ({ frame, origin, kept }: FilmCut, props: doom.FilmShot): readonly doom.Write[] =>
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

export const lengthWrites = (cut: FilmCut, wanted: number): readonly doom.Write[] =>
  shotWrites(cut, lasting(cut.kept, bounded(beatLimits, wanted)))
