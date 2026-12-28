import type { AnyFilm } from "@/film-read/read-film"
import { frameAt, lengthOf, placeAt } from "./film-time"

type Turn = "working" | "done" | "cut"
type Stretch = { readonly from?: number; readonly to: number; readonly whole?: true }

function spanOf(film: AnyFilm, shot: string) {
  const from = frameAt(film, { shot, beats: 0 })
  const to = frameAt(film, { shot, beats: Infinity })
  return from === null || to === null ? null : { from, to }
}

export function shotArrivals() {
  let waiting: readonly string[] = []
  let stays = false
  let came: ReadonlySet<string> = new Set()
  let old: ReadonlySet<string> | null = null
  let made = false
  let seen = { from: 0, to: 0 }
  let run: { readonly shots: readonly string[]; readonly last: string; readonly to: number } | null = null

  function reach(film: AnyFilm, first: string, before: readonly string[] = []) {
    const shots = [...before, first]
    let last = first
    let to = spanOf(film, first)?.to ?? null
    while (to !== null && to + 1 < lengthOf(film)) {
      const { shot } = placeAt(film, to + 1)
      if (!waiting.includes(shot)) break
      waiting = waiting.filter((each) => each !== shot)
      last = shot
      shots.push(shot)
      to = spanOf(film, shot)?.to ?? to
    }
    return to === null ? null : { shots, last, to }
  }

  function forget() {
    waiting = []
    came = new Set()
    old = null
    made = false
    run = null
  }

  function wholeOnce(film: AnyFilm): Stretch | null {
    if (!made) return null
    const whole = { from: 0, to: lengthOf(film) - 1, whole: true } as const
    const fresh = film.shots.length > 0 && film.shots.every(({ id }) => came.has(id) && old?.has(id) !== true)
    made = false
    old = null
    return !fresh || (seen.from === whole.from && seen.to === whole.to) ? null : whole
  }

  return {
    add(shots: readonly string[]) {
      if (stays) return
      waiting = [...waiting.filter((each) => !shots.includes(each)), ...shots]
      came = new Set([...came, ...shots])
    },
    turn(end: Turn, film: AnyFilm | null) {
      if (end === "working" && old === null) {
        came = new Set()
        old = new Set(film?.shots.map(({ id }) => id))
      }
      if (end === "cut") old = null
      made = end === "done" && old !== null
    },
    forget,
    stay() {
      stays = true
      forget()
    },
    stays: () => stays,
    follow() {
      stays = false
    },
    ended(): readonly string[] {
      const shots = run?.shots ?? []
      run = null
      return shots
    },
    next(film: AnyFilm, playing: boolean): Stretch | null {
      if (playing) {
        if (run === null) return null
        const { to } = run
        run = reach(film, run.last, run.shots) ?? run
        seen = { ...seen, to: run.to }
        return run.to === to ? null : { to: run.to }
      }
      const first = waiting.find((shot) => spanOf(film, shot) !== null)
      const span = first === undefined ? null : spanOf(film, first)
      if (first === undefined || span === null) return wholeOnce(film)
      waiting = waiting.filter((each) => each !== first)
      run = reach(film, first)
      seen = { from: span.from, to: run?.to ?? span.to }
      return seen
    },
  }
}
