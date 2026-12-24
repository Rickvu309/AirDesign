import { channels, hexOf, over } from "./color.js"
import type { GradientStop, Hex } from "./paint.js"

type Stop = GradientStop<Hex>

const steps = 8

export const gradientMiddle = { x: 0.5, y: 0.5 } as const

export function mixedStop(from: Stop, to: Stop, share: number): Stop {
  const [start, end] = [from.opacity ?? 1, to.opacity ?? 1]
  return {
    at: from.at + (to.at - from.at) * share,
    color: hexOf(over(channels(to.color), share, channels(from.color))),
    ...(start === 1 && end === 1 ? {} : { opacity: start + (end - start) * share }),
  }
}

function weighedStop(from: Stop, to: Stop, share: number): Stop {
  const mixed = mixedStop(from, to, share)
  const weight = ((to.opacity ?? 1) * share) / (mixed.opacity ?? 1)
  return { ...mixed, color: mixedStop(from, to, weight).color }
}

const clear = (stop: Stop) => stop.opacity === 0

export function straightStops(stops: readonly Stop[]): readonly Stop[] {
  if (stops.every(({ opacity = 1 }) => opacity === 1)) return stops
  let floor = 0
  const placed = stops.map((stop) => ({ ...stop, at: (floor = Math.max(floor, stop.at)) }))
  return placed.flatMap((stop, index) => {
    const [before, after] = [placed[index - 1], placed[index + 1]]
    if (clear(stop)) {
      const beside = [before, after].flatMap((each) => (each === undefined || clear(each) ? [] : [each.color]))
      return beside.length === 0 ? [stop] : [...new Set(beside)].map((color) => ({ ...stop, color }))
    }
    if (after === undefined || clear(after) || after.at === stop.at || after.color === stop.color) return [stop]
    if ((after.opacity ?? 1) === (stop.opacity ?? 1)) return [stop]
    const between = Array.from({ length: steps - 1 }, (_, at) => weighedStop(stop, after, (at + 1) / steps))
    return [stop, ...between]
  })
}
