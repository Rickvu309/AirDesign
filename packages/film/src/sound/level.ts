import type { Rest } from "./rest.js"

export const rate = 48_000

type Samples = Float32Array

function energyIn(left: Samples, right: Samples, hop: number): Float64Array {
  const size = Math.round(hop * rate)
  const out = new Float64Array(Math.floor(left.length / size))
  for (const samples of left === right ? [left] : [left, right]) {
    let [a1, a2, b1, b2] = [0, 0, 0, 0]
    let index = 0
    for (let step = 0; step < out.length; step++) {
      let sum = 0
      for (const end = index + size; index < end; index++) {
        const value = samples[index]! + 1e-20
        const shelf = 1.53512485958697 * value + a1
        a1 = -2.69169618940638 * value + 1.69065929318241 * shelf + a2
        a2 = 1.19839281085285 * value - 0.73248077421585 * shelf
        const passed = shelf + b1
        b1 = -2 * shelf + 1.99004745483398 * passed + b2
        b2 = shelf - 0.99007225036621 * passed
        sum += passed * passed
      }
      out[step]! += sum / size
    }
  }
  return out
}

const decibels = (energy: number) => -0.691 + 10 * Math.log10(energy + 1e-20)
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)

export function loudness(left: Samples, right: Samples, hop = 0.1): { readonly all: number; readonly max: number } {
  const steps = [...energyIn(left, right, hop)]
  const blocks =
    steps.length < 4 ? [mean(steps)] : steps.slice(3).map((_, index) => mean(steps.slice(index, index + 4)))
  const loud = blocks.filter((energy) => decibels(energy) > -70)
  const gate = decibels(mean(loud)) - 10
  return {
    all: decibels(mean(loud.filter((energy) => decibels(energy) > gate))),
    max: steps.reduce((most, energy) => Math.max(most, decibels(energy)), -200),
  }
}

const stride = 32

function shapeBy(left: Samples, right: Samples, gains: Samples) {
  for (let step = 0, index = 0; index < left.length; step++) {
    let gain = gains[step]!
    const slope = (gains[step + 1]! - gain) / stride
    for (const end = Math.min(left.length, index + stride); index < end; index++, gain += slope) {
      left[index]! *= gain
      right[index]! *= gain
    }
  }
}

export function glue(left: Samples, right: Samples, gain: number) {
  const steps = Math.ceil(left.length / stride)
  const gains = new Float32Array(steps + 1)
  const over = 10 ** (-17 / 10)
  let [level, less] = [0, 0]
  for (let step = 0; step < steps; step++) {
    let sum = 0
    const end = Math.min(left.length, (step + 1) * stride)
    for (let index = step * stride; index < end; index++) sum += left[index]! ** 2 + right[index]! ** 2
    level += ((sum * gain * gain) / (2 * stride) - level) * 0.06
    const wanted = level > over ? 4.2 * Math.log10(level / over) : 0
    less += (wanted - less) * (wanted > less ? 0.035 : 0.0042)
    gains[step] = gain * 10 ** (-less / 20)
  }
  gains[steps] = gains[steps - 1] ?? gain
  shapeBy(left, right, gains)
}

const between = [0.25, 0.5, 0.75].map((part) =>
  Float64Array.from({ length: 16 }, (_, index) => {
    const t = index - 7 - part
    return (Math.sin(Math.PI * t) / (Math.PI * t)) * (0.5 + 0.5 * Math.cos((Math.PI * t) / 8.5))
  }),
)

function peakBetween(samples: Samples, index: number): number {
  let top = 0
  for (const phase of between) {
    let sum = 0
    for (let tap = 0; tap < 16; tap++) sum += phase[tap]! * samples[index - 7 + tap]!
    top = Math.max(top, Math.abs(sum))
  }
  return top
}

const ahead = 6

export async function limit(left: Samples, right: Samples, gain: number, ceiling: number, rest: Rest) {
  const steps = Math.ceil(left.length / stride)
  const need = new Float32Array(steps + 1).fill(1)
  const close = (ceiling / gain) * 0.72
  for (const samples of [left, right])
    for (let step = 0; step < steps; step++) {
      let top = 0
      const end = Math.min(samples.length, (step + 1) * stride)
      for (let index = step * stride; index < end; index++) {
        const value = Math.abs(samples[index]!)
        if (value > top) top = value
        if (value > close && index > 8 && index < samples.length - 9) top = Math.max(top, peakBetween(samples, index))
      }
      need[step] = Math.min(need[step]!, ceiling / (top * gain + 1e-9))
      if (step % 500 === 0) await rest()
    }
  const low = need.map((_, step) => Math.min(...need.subarray(Math.max(0, step - ahead), step + ahead + 1)))
  for (let step = 1; step <= steps; step++)
    low[step] = Math.min(low[step]!, low[step - 1]! + (1 - low[step - 1]!) * 0.012 + 1e-5)
  const gains = low.map((_, step) => {
    let sum = 0
    for (let by = 1 - ahead; by < ahead; by++) sum += low[Math.min(steps, Math.max(0, step + by))]!
    return (gain * sum) / (2 * ahead - 1)
  })
  shapeBy(left, right, gains)
}
