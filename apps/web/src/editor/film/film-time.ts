import type { Film } from "@airdesign/film"

type Tempo = Pick<Film, "bpm" | "fps">

export const framesIn = ({ bpm, fps }: Tempo, beats: number): number => (beats * 60 * fps) / bpm
export const beatsIn = ({ bpm, fps }: Tempo, frames: number): number => (frames * bpm) / 60 / fps

const played = ({ shots }: Film) => shots.filter(({ skipped }) => skipped !== true)

export const beatsOf = (film: Film): number => played(film).reduce((sum, { beats }) => sum + beats, 0)

export const startOf = (film: Film, index: number): number =>
  Math.round(
    framesIn(
      film,
      played(film)
        .slice(0, index)
        .reduce((sum, { beats }) => sum + beats, 0),
    ),
  )

export const lengthOf = (film: Film): number => startOf(film, played(film).length)

export function shotAt(film: Film, frame: number): number {
  const shots = played(film)
  const next = shots.findIndex((_, index) => frame < startOf(film, index + 1))
  return next === -1 ? shots.length - 1 : next
}

export type FilmPlace = { readonly shot: string; readonly beats: number }

export function placeAt(film: Film, frame: number): FilmPlace {
  const index = shotAt(film, frame)
  const shots = played(film)
  const before = shots.slice(0, index).reduce((sum, { beats }) => sum + beats, 0)
  return { shot: (shots[index] ?? film.shots[0]).id, beats: Math.max(0, beatsIn(film, frame) - before) }
}

export function frameAt(film: Film, { shot, beats }: FilmPlace): number | null {
  const index = played(film).findIndex(({ id }) => id === shot)
  if (index === -1) return null
  const first = startOf(film, index)
  const last = Math.max(first, startOf(film, index + 1) - 1)
  return Math.min(last, Math.round(first + framesIn(film, beats)))
}

export function steppedBeat(film: Film, frame: number, step: number): number {
  const frameOf = (beat: number) => Math.round(framesIn(film, beat))
  const near = Math.round(beatsIn(film, frame))
  const next = step > 0 ? (frameOf(near) > frame ? near : near + 1) : frameOf(near) < frame ? near : near - 1
  return Math.min(lengthOf(film) - 1, Math.max(0, frameOf(next)))
}

const barSteps = [1, 2, 4, 8, 16, 32, 64, 128, 256]

export const rulerStep = (beatWidth: number, room = 44): number =>
  barSteps.find((step) => step * beatWidth >= room) ?? 512

export function clockShown(frames: number, fps: number): string {
  const tenths = Math.floor((frames / fps) * 10 + 1e-6)
  const seconds = Math.floor(tenths / 10)
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}.${String(tenths % 10)}`
}
