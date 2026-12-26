import { circle, clamp, smooth } from "../pose/numbers.js"
import { viewAt } from "../pose/track.js"
import type { Beats } from "./plan.js"

export const span = (value: number, from: number, to: number): number => clamp((value - from) / (to - from))

export function spring(time: number, swings: number, damping: number): number {
  if (time <= 0) return 0
  const speed = swings * circle
  const swung = speed * Math.sqrt(1 - damping * damping)
  return (
    1 -
    Math.exp(-damping * speed * time) * (Math.cos(swung * time) + ((damping * speed) / swung) * Math.sin(swung * time))
  )
}

const along = (beat: number, points: readonly (readonly [number, number])[]) =>
  viewAt(
    points.map(([at, value]) => ({ at, view: { value } })),
    beat,
  ).value

const breath = (beat: number, from: number, long: number, deep: number) =>
  deep * (smooth(span(beat, from, from + 0.9 * long)) - smooth(span(beat, from + 0.9 * long, from + 2 * long)))

export function motionOf({ first, through, pull, early, late }: Beats, second: number) {
  const tight = (beat: number): number =>
    breath(beat, 0.2 * early, early, 0.55) +
    breath(beat, 2.2 * early, early, 0.8) +
    smooth(span(beat, first - 0.8 * early, first)) * (1 - smooth(span(beat, first, through + 0.4 * early))) +
    0.55 * spring((beat - pull) / second, 3.2, 0.3)
  return {
    tight,
    deep: (beat: number): number =>
      along(beat, [
        [0, -24],
        [through - 1.2 * early, -19],
        [through + 0.55 * late, 1.2],
        [through + 1.6 * late, 0],
      ]),
    light: (beat: number): number =>
      along(beat, [
        [0, 0.2],
        [first - 0.4 * early, 0.4],
        [through - early, 0.8],
        [through + 0.8 * late, 1],
        [pull, 1.05],
        [pull + late, 1.2],
      ]) *
      (1 + 0.5 * tight(beat) * (1 - smooth(span(beat, first - 0.1 * early, first + 0.6 * early)))),
    glow: (beat: number): number =>
      along(beat, [
        [0, 0.02],
        [first, 0.12],
        [through - 1.4 * early, 0.8],
        [through - 0.4 * early, 1.1],
        [through + 1.4 * late, 0.3],
      ]),
  }
}

export type Motion = ReturnType<typeof motionOf>
