import type { AnyFilm } from "@/film-read/read-film"

type Tempo = Pick<AnyFilm, "bpm" | "fps">

export const framesIn = ({ bpm, fps }: Tempo, beats: number): number => (beats * 60 * fps) / bpm
export const beatsIn = ({ bpm, fps }: Tempo, frames: number): number => (frames * bpm) / 60 / fps

const played = ({ shots }: AnyFilm) => shots.filter(({ skipped }) => skipped !== true)

export const beatsOf = (film: AnyFilm): number => played(film).reduce((sum, { beats }) => sum + beats, 0)

export const startOf = (film: AnyFilm, index: number): number =>
  Math.round(
    framesIn(
      film,
      played(film)
        .slice(0, index)
        .reduce((sum, { beats }) => sum + beats, 0),
    ),
  )

export const lengthOf = (film: AnyFilm): number => startOf(film, played(film).length)

export function shotAt(film: AnyFilm, frame: number): number {
  const shots = played(film)
  const next = shots.findIndex((_, index) => frame < startOf(film, index + 1))
  return next === -1 ? shots.length - 1 : next
}

export function stillAt(film: AnyFilm, frame: number) {
  const index = shotAt(film, frame)
  const shot = played(film)[index]
  return shot === undefined ? null : { shot, frame: frame - startOf(film, index) }
}

export type FilmPlace = { readonly shot: string; readonly beats: number }

export function placeAt(film: AnyFilm, frame: number): FilmPlace {
  const index = shotAt(film, frame)
  const shots = played(film)
  const before = shots.slice(0, index).reduce((sum, { beats }) => sum + beats, 0)
  return { shot: (shots[index] ?? film.shots[0]).id, beats: Math.max(0, beatsIn(film, frame) - before) }
}

export function frameAt(film: AnyFilm, { shot, beats }: FilmPlace): number | null {
  const index = played(film).findIndex(({ id }) => id === shot)
  if (index === -1) return null
  const first = startOf(film, index)
  const last = Math.max(first, startOf(film, index + 1) - 1)
  return Math.min(last, Math.round(first + framesIn(film, beats)))
}

export function steppedBeat(film: AnyFilm, frame: number, step: number): number {
  const frameOf = (beat: number) => Math.round(framesIn(film, beat))
  const near = Math.round(beatsIn(film, frame))
  const next = step > 0 ? (frameOf(near) > frame ? near : near + 1) : frameOf(near) < frame ? near : near - 1
  return Math.min(lengthOf(film) - 1, Math.max(0, frameOf(next)))
}

const tenthsIn = (frames: number, fps: number) => Math.floor((frames / fps) * 10 + 1e-6)

export function timeShown(frames: number, fps: number): string {
  const seconds = Math.floor(tenthsIn(frames, fps) / 10)
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`
}

export const clockShown = (frames: number, fps: number): string =>
  `${timeShown(frames, fps)}.${String(tenthsIn(frames, fps) % 10)}`
