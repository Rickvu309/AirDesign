import * as doom from "@airdesign/doom"
import type { AnyFilm } from "@/film-read/read-film"

const none = "none"
export const usualLevel = 0.8

export const musicLevel = ({ score }: Pick<AnyFilm, "score">): number =>
  score === undefined || score.music === none ? 0 : (score.level?.music ?? usualLevel)

export function musicWrites(view: doom.Doom, level: number): readonly doom.Write[] {
  const deck = doom.deckNode(view)
  if (deck === undefined) return []
  const write = { node: deck.id, prop: doom.filmWriteKey("level.music"), value: level }
  const silent = doom.propOf(deck, "film")?.music === none
  return level > 0 && silent ? [write, { node: deck.id, prop: doom.filmWriteKey("music"), value: null }] : [write]
}
