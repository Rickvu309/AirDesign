import type { Resolved } from "@airdesign/doom"
import { textOf } from "../plan/plan.js"
import { type Places, still } from "../see/places.js"
import type { Staged } from "../see/staged.js"
import { reading, restingIn, wordsSaid } from "../see/words.js"
import type { Stretch } from "./clock.js"

const calmer = 1.1

function sayingsIn({ directed, plan }: Staged, layer: Resolved, beats: number) {
  const turns = (directed.motion[layer.id]?.moves ?? [])
    .filter(({ from, to }) => from?.text !== undefined || to?.text !== undefined)
    .map((move) => ({ ...move, ...plan.spans.get(layer.id)!.get(move.id)! }))
    .toSorted((one, other) => one.start - other.start)
  let [at, said] = [0, textOf(layer)]
  const all = turns.map(({ from, to, back, start, end }) => {
    const text = from?.text ?? said
    const before = { start: at, end: start, text }
    said = back === true ? text : (to?.text ?? textOf(layer))
    at = end
    return before
  })
  return [...all, { start: at, end: beats, text: said }]
}

export function readingsIn(staged: Staged, places: Places, bpm: number) {
  const { paths, placeAt, tall, beats } = places
  const resting = restingIn(staged, places, bpm)
  const inSeconds = (long: number) => (long * 60) / bpm
  return [...paths].flatMap(([layer, path]) => {
    const restsAt = resting(layer)
    return sayingsIn(staged, path.at(-1)!, beats).flatMap(({ start: first, end: last, text }) => {
      const words = wordsSaid(text)
      if (words < reading.words) return []
      const over: Stretch[] = []
      let [high, moves] = [0, 0]
      for (let start = first; start < last; start += reading.step) {
        const beat = start + reading.step / 2
        const place = restsAt(beat)
        if (place === undefined) continue
        const { x, y, w, h, letter } = place
        if (x <= -still || y <= -still || x + w >= 1 + still || y + h >= tall + still) continue
        high = Math.max(high, letter)
        const next = placeAt(layer, beat + reading.next)
        moves = Math.max(moves, Math.hypot(next.x - x, next.y - y, next.w - w) / inSeconds(reading.next))
        const end = Math.min(last, start + reading.step)
        const joined = over.at(-1)
        if (joined?.end === start) over.splice(-1, 1, { start: joined.start, end })
        else over.push({ start, end })
      }
      if (high < reading.letter) return []
      const stands = inSeconds(over.reduce((long, { start, end }) => long + end - start, 0))
      const steady = stands * Math.min(1, (moves * calmer) / reading.speed)
      const least = reading.start + words * reading.each
      return [{ layer, over, stands, least, seconds: Math.max(least, steady) }]
    })
  })
}
