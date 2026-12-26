import { clamp, mix, smooth } from "../pose/numbers.js"

const pulses = [0.75, 1.75] as const
const grow = 2.4
export const jump = 4
export const land = 5
const firstCopies = 6
const gaps = [1, 0.5, 0.5, 0.5, 0.25]
const lastWait = 2
const mostDoublings = 9

export const span = (value: number, from: number, to: number): number => clamp((value - from) / (to - from))
export const bump = (value: number): number => (value <= 0 || value >= 1 ? 0 : 4 * value * (1 - value))

export type Copies = {
  readonly doublings: number
  readonly born: (beat: number) => number
  readonly stepped: (doubling: number, beat: number) => number
  readonly spread: (beat: number) => number
  readonly wave: number
}

function splitsOf(doublings: number): number[] {
  const splits: number[] = []
  for (let at = firstCopies; splits.length < doublings; at += gaps[splits.length - 1] ?? 0.25) splits.push(at)
  return splits
}

export function copiesOf(many: number, beats: number): Copies {
  let doublings = clamp(Math.round(Math.log2(Math.max(1, many))), 0, mostDoublings)
  while (doublings > 0 && splitsOf(doublings).at(-1)! + lastWait > beats) doublings--
  const splits = splitsOf(doublings)
  const next = (doubling: number, otherwise: number) => splits[doubling + 1] ?? splits[doubling]! + otherwise
  return {
    doublings,
    born: (beat) => splits.filter((split) => beat >= split).length,
    stepped(doubling, beat) {
      const split = splits[doubling]!
      return span(beat, split, split + Math.min(0.62, (next(doubling, 0.5) - split) * 1.25))
    },
    spread: (beat) =>
      splits.reduce(
        (sum, split, doubling) =>
          sum + smooth(span(beat, split - (doubling > 0 ? 0.3 : 0.55), next(doubling, 0.4) + 0.35)),
        0,
      ),
    wave: doublings === 0 ? Infinity : Math.max(10, Math.ceil(splits.at(-1)! + 0.5)) - 0.6,
  }
}

export function swellAt(beat: number): number {
  const pulse = (at: number, high: number) =>
    high * (beat < at ? smooth(span(beat, at - 0.36, at)) : 1 - smooth(span(beat, at, at + 0.68)))
  const grown = smooth(span(beat, grow, grow + 0.6))
  const shiver = 0.05 * Math.sin((beat - grow - 0.6) * 26) * smooth(span(beat, grow + 0.6, jump - 0.3))
  const last = 0.38 * smooth(span(beat, jump - 0.55, jump + 0.1))
  return clamp(pulse(pulses[0], 0.36) + pulse(pulses[1], 0.52) + 0.62 * grown + shiver + last)
}

const settles = (beat: number, from: number, fade: number, turns: number) => ({
  sine: beat > from ? Math.exp(-(beat - from) * fade) * Math.sin((beat - from) * turns) : 0,
  cosine: Math.exp(-(beat - from) * fade) * Math.cos((beat - from) * turns),
})

export const squashAt = (beat: number): number =>
  beat < land ? 1 + 0.1 * bump(span(beat, jump, land)) : 1 - 0.13 * settles(beat, land, 3.4, 10.5).cosine

export const rockAt = (beat: number): number => 0.09 * settles(beat, land, 2.6, 9).sine

export type Paper = { readonly pull: number; readonly jolt: number; readonly away: number; readonly gone: boolean }

export const paperAt = (beat: number, copies: Copies): Paper => ({
  pull: beat > jump ? -0.3 * settles(beat, jump, 2.75, 13.8).cosine : 0.42 * Math.max(0.004, swellAt(beat)),
  jolt: 0.45 * settles(beat, land, 2.2, 6.9).sine,
  away: copies.doublings > 0 ? smooth(span(beat, 6.35, 7.7)) : 0,
  gone: beat > jump,
})

const looks = [
  [0, 76],
  [1.3, 62],
  [2.8, 38],
  [4.4, 0],
] as const
const looksAskew = [
  [0, 78],
  [1.3, 71],
  [2.8, 64],
  [jump, 62],
  [land - 0.05, 0],
] as const

export function heightOfEye(beat: number, last: number, askew: boolean): number {
  const keys = (askew ? looksAskew : looks).map(([at, high]) => [at, high === 0 ? last : high] as const)
  const slope = (at: number) => {
    const [before, here, after] = [keys[at - 1], keys[at]!, keys[at + 1]]
    if (before === undefined || after === undefined) return 0
    const [left, right] = [(here[1] - before[1]) / (here[0] - before[0]), (after[1] - here[1]) / (after[0] - here[0])]
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right)
  }
  const next = keys.findIndex(([at]) => at > beat)
  if (next <= 0) return next === 0 ? keys[0]![1] : last
  const [from, to] = [keys[next - 1]!, keys[next]!]
  const long = to[0] - from[0]
  const t = (beat - from[0]) / long
  return mix(from[1], to[1], t * t * (3 - 2 * t)) + t * (1 - t) * long * ((1 - t) * slope(next - 1) - t * slope(next))
}
