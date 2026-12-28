import * as doom from "@airdesign/doom"
import type { AnyFilm } from "@/film-read/read-film"

const none = "none"
export const usualLevel = 0.8

const songsIn = (view: doom.Doom) => doom.songsOf(doom.propOf(doom.deckNode(view), "film"))
type Song = ReturnType<typeof songsIn>[number][1]

export const songIn = (view: doom.Doom): Song | undefined => songsIn(view)[0]?.[1]

export function songWrites(view: doom.Doom, song: Song | null): readonly doom.Write[] {
  const deck = doom.deckNode(view)
  if (deck === undefined) return []
  const at = (id: string) => doom.filmWriteKey(`track.${id}`)
  const gone = songsIn(view).flatMap(([id]): doom.Write[] =>
    song !== null && id === "song" ? [] : [{ node: deck.id, prop: at(id), value: null }],
  )
  return song === null ? gone : [...gone, { node: deck.id, prop: at("song"), value: song }]
}

export const musicLevel = ({ score }: Pick<AnyFilm, "score">): number =>
  score === undefined || score.music === none ? 0 : (score.level?.music ?? usualLevel)

export function musicWrites(view: doom.Doom, level: number): readonly doom.Write[] {
  const deck = doom.deckNode(view)
  if (deck === undefined) return []
  const write = { node: deck.id, prop: doom.filmWriteKey("level.music"), value: level }
  const silent = doom.propOf(deck, "film")?.music === none
  return level > 0 && silent ? [write, { node: deck.id, prop: doom.filmWriteKey("music"), value: null }] : [write]
}
