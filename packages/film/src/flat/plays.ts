import { between, type Line, usual } from "./line.js"
import type { FlatShot, Track } from "./shot.js"

export type Clock = (beat: number, secondsPerBeat: number) => number

export type Play = NonNullable<FlatShot["plays"]>[string]

const looks = 32

const speedsIn = (tracks: readonly Track[]): readonly Line<number>[] =>
  tracks
    .map(({ keys }) =>
      keys
        .flatMap(({ at, speed, ease = usual }) => (speed === undefined ? [] : [{ at, value: speed, feel: ease }]))
        .toSorted((one, other) => one.at - other.at),
    )
    .filter((line) => line.length > 0)

export function clockOf({ from = 0, speed = 1 }: Play, tracks: readonly Track[]): Clock {
  const lines = speedsIn(tracks)
  const speedAt = (beat: number) =>
    lines.reduce((fast, line) => {
      const { from: slow, to, time } = between(line, beat)!
      return fast * Math.max(0, slow + (to - slow) * time)
    }, speed)
  const past = [0]
  const upTo = (look: number): number => {
    for (let at = past.length; at <= look; at++) past.push(past[at - 1]! + speedAt((at - 0.5) / looks) / looks)
    return past[look]!
  }
  return (beat, secondsPerBeat) => {
    if (lines.length === 0) return from + Math.max(0, beat) * speed * secondsPerBeat
    const at = Math.max(0, beat) * looks
    const look = Math.floor(at)
    const [start, end] = [upTo(look), upTo(look + 1)]
    return from + (start + (end - start) * (at - look)) * secondsPerBeat
  }
}

export function momentIn(seconds: number, lasts: number, { from = 0, hold = false }: Play): number {
  const first = Math.min(from, lasts)
  if (seconds < lasts || hold || lasts <= first) return Math.min(seconds, lasts)
  return first + ((seconds - first) % (lasts - first))
}
