import type { AnyFilm } from "@/film-read/read-film"
import { frameAt, lengthOf, placeAt } from "./film-time"

type Stretch = { readonly from?: number; readonly to: number }

function spanOf(film: AnyFilm, shot: string) {
  const from = frameAt(film, { shot, beats: 0 })
  const to = frameAt(film, { shot, beats: Infinity })
  return from === null || to === null ? null : { from, to }
}

export function shotArrivals() {
  let waiting: readonly string[] = []
  let stays = false
  let run: { readonly last: string; readonly to: number } | null = null

  function reach(film: AnyFilm, first: string) {
    let last = first
    let to = spanOf(film, first)?.to ?? null
    while (to !== null && to + 1 < lengthOf(film)) {
      const { shot } = placeAt(film, to + 1)
      if (!waiting.includes(shot)) break
      waiting = waiting.filter((each) => each !== shot)
      last = shot
      to = spanOf(film, shot)?.to ?? to
    }
    return to === null ? null : { last, to }
  }

  return {
    add(shots: readonly string[]) {
      if (!stays) waiting = [...waiting.filter((each) => !shots.includes(each)), ...shots]
    },
    forget() {
      waiting = []
      run = null
    },
    stay() {
      stays = true
      waiting = []
      run = null
    },
    stays: () => stays,
    follow() {
      stays = false
    },
    ended() {
      run = null
    },
    next(film: AnyFilm, playing: boolean): Stretch | null {
      if (playing) {
        if (run === null) return null
        const { to } = run
        run = reach(film, run.last) ?? run
        return run.to === to ? null : { to: run.to }
      }
      const first = waiting.find((shot) => spanOf(film, shot) !== null)
      const span = first === undefined ? null : spanOf(film, first)
      if (first === undefined || span === null) return null
      waiting = waiting.filter((each) => each !== first)
      run = reach(film, first)
      return { from: span.from, to: run?.to ?? span.to }
    },
  }
}
