import { clamp, fract, mix, smooth } from "../pose/numbers.js"
import { span } from "../leap/beats.js"

type Tempo = { readonly bpm: number; readonly fps: number }

const readable = 2.4
const usualLong = 5.8
const quickest = 0.55
const steps = 32
const slowest = 0.92
const ringed = { least: 14, usual: 23, most: 32 } as const
const waves = 2

export type Spin = {
  readonly many: number
  readonly alone: number
  readonly gathered: number
  readonly snap: number
  readonly bands: number
  readonly still: number
  readonly turned: (seconds: number) => number
  readonly open: (seconds: number) => number
  readonly danced: (place: number, seconds: number) => number
  readonly dancing: (seconds: number) => number
}

const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)

export function spinOf(long: number, { bpm, fps }: Tempo, asked: number | null): Spin {
  const beat = 60 / bpm
  const many = clamp(Math.round(asked ?? ringed.usual), ringed.least, ringed.most)
  const pace = clamp(long / usualLong, quickest, 1)
  const [alone, gathered, snap] = [0.7 * pace, 1.9 * pace, 2.4 * pace]
  const bands = snap + 0.4
  const close = bands + 0.3
  const still = close + 0.5
  const rate = (at: number) => {
    if (at < snap) return readable * smooth(span(at, alone, snap * 0.9))
    if (at < bands) return mix(readable, fps * slowest, inOut(span(at, snap, bands)))
    return fps * mix(1, slowest, (1 - span(at, close, still)) ** 2)
  }
  const each = 1 / (fps * steps)
  const sums = [0]
  while ((sums.length - 1) * each < long + 2 * each + still) {
    const last = sums.length - 1
    sums.push(sums[last]! + rate((last + 0.5) * each) * each)
  }
  const summed = (at: number) => {
    const place = clamp(at / each, 0, sums.length - 1.001)
    const from = Math.floor(place)
    return mix(sums[from]!, sums[from + 1]!, place - from)
  }
  const late = fract(fps * still - 0.5 - summed(still) + 0.5) - 0.5
  const turned = (at: number) => summed(at) + late * smooth(span(at, snap, bands))
  return {
    many,
    alone,
    gathered,
    snap,
    bands,
    still,
    turned,
    open: (at) => mix(mix(1, 2, smooth(span(at, snap, bands))), 0.04, smooth(span(at, close, still))),
    danced: (place, at) => fract(at / beat + (place * waves) / many),
    dancing: (at) => smooth(span(at, snap + 0.1, bands)),
  }
}
