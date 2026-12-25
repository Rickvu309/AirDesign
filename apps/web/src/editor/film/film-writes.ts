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

export function lengthWrites({ frame, origin, kept }: FilmCut, wanted: number): readonly doom.Write[] {
  const beats = bounded(beatLimits, wanted)
  if (beats === kept.beats) return []
  const props = {
    ...kept,
    beats,
    actors: kept.actors.map((actor) => ({ ...actor, at: Math.min(actor.at, beats) })),
    ...(kept.freeze === undefined ? {} : { freeze: Math.min(kept.freeze, beats) }),
  }
  return [{ node: frame, prop: "origin", value: { ...origin, props } }]
}
