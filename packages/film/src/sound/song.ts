import type { Song } from "../film.js"
import { loudness, rate } from "./level.js"
import type { Rest } from "./rest.js"

type Samples = Float32Array<ArrayBuffer>
type Pair = readonly [left: Samples, right: Samples]
export type Cut = { readonly pair: Pair; readonly key: number }

const hop = 480
const second = rate / hop
const level = -20
const quiet = 1e-6
const opens = 0.004
const closes = 1.2
const around = 2
const early = 0.12
const silence = -50
const notes = { low: 45, high: 81, size: 8192, step: 3 * rate } as const
const majors = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88] as const
const minors = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] as const

type Steps = { readonly loud: Float64Array; readonly hits: Float64Array }

async function stepsOf([left, right]: Pair, rest: Rest): Promise<Steps> {
  const count = Math.floor(left.length / hop)
  const [loud, hits] = [new Float64Array(count), new Float64Array(count)]
  let [last, wasLow, wasHigh] = [0, 0, 0]
  for (let step = 0; step < count; step++) {
    if (step % 400 === 0) await rest()
    let [low, high] = [0, 0]
    for (let index = step * hop, end = index + hop; index < end; index++) {
      const value = (left[index]! + right[index]!) / 2
      low += value * value
      high += (value - last) ** 2
      last = value
    }
    loud[step] = low / hop
    const [nowLow, nowHigh] = [Math.log10(low / hop + quiet), Math.log10(high / hop + quiet)]
    if (step > 0) hits[step] = Math.max(0, nowLow - wasLow) + Math.max(0, nowHigh - wasHigh)
    wasLow = nowLow
    wasHigh = nowHigh
  }
  return { loud, hits }
}

function sumsOf(values: Float64Array): Float64Array {
  const sums = new Float64Array(values.length + 1)
  for (let at = 0; at < values.length; at++) sums[at + 1] = sums[at]! + values[at]!
  return sums
}

export async function startIn(song: Pair, seconds: number, rest: Rest): Promise<number> {
  const { loud, hits } = await stepsOf(song, rest)
  const most = loud.reduce((top, each) => Math.max(top, each), 0)
  const first = Math.max(
    0,
    loud.findIndex((each) => each > most * 1e-3),
  )
  const long = Math.round(seconds * second)
  const last = loud.length - long
  if (last <= first) return Math.min(first, Math.max(0, loud.length - 1)) / second
  const sums = sumsOf(loud)
  const between = (from: number, to: number) => {
    const [start, end] = [Math.max(0, from), Math.min(loud.length, to)]
    return end <= start ? 0 : (sums[end]! - sums[start]!) / (end - start)
  }
  const whole = Math.log10(between(first, loud.length) + quiet)
  const sharp = hits.reduce((top, hit) => Math.max(top, hit), quiet)
  const look = Math.round(around * second)
  const isHit = (at: number) => {
    const near = hits.subarray(Math.max(0, at - 4), at + 5)
    return hits[at]! > 0.25 * sharp && near.every((hit) => hit <= hits[at]!)
  }
  let [best, start] = [-Infinity, first]
  for (let at = first; at <= last; at++) {
    if (at % 500 === 0) await rest()
    if (at !== first && !isHit(at)) continue
    const strong = Math.min(0.4, Math.log10(between(at, at + long) + quiet) - whole)
    const comes = Math.log10(between(at, at + look) + quiet) - Math.log10(between(at - look, at) + quiet)
    const steady = Math.min(0, Math.log10(between(at, at + look) + quiet) - whole)
    const score = strong + 0.5 * steady + 0.35 * Math.min(1, Math.max(-1, comes)) - (early * at) / loud.length
    if (score > best) [best, start] = [score, at]
  }
  return start / second
}

function keyOf([left, right]: Pair): number {
  const chroma = new Float64Array(12)
  for (let from = 0; from + notes.size <= left.length; from += notes.step)
    for (let note = notes.low; note <= notes.high; note++) {
      const turn = 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((note - 69) / 12)) / rate)
      let [one, two] = [0, 0]
      for (let index = 0; index < notes.size; index++) {
        const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / notes.size)
        const next = window * (left[from + index]! + right[from + index]!) + turn * one - two
        two = one
        one = next
      }
      chroma[note % 12]! += Math.sqrt(Math.max(0, one * one + two * two - turn * one * two))
    }
  let [best, key] = [-Infinity, 0]
  for (const [shape, up] of [
    [majors, 0],
    [minors, 3],
  ] as const) {
    const middle = shape.reduce((sum, each) => sum + each, 0) / 12
    for (let root = 0; root < 12; root++) {
      const fits = shape.reduce((sum, each, at) => sum + (each - middle) * chroma[(at + root) % 12]!, 0)
      if (fits > best) [best, key] = [fits, (root + up) % 12]
    }
  }
  return key
}

export async function cutOf(song: Pair, wish: Song, seconds: number, rest: Rest): Promise<Cut> {
  const long = song[0].length
  const length = Math.round(seconds * rate)
  const latest = long > length ? long - length : long - 1
  const from = long > length ? wish.from : undefined
  const wanted = from ?? (await startIn(song, seconds, rest))
  const start = Math.max(0, Math.min(latest, Math.round(wanted * rate)))
  const pair: Pair = [new Float32Array(length), new Float32Array(length)]
  for (const [side, samples] of pair.entries()) samples.set(song[side]!.subarray(start, start + length))
  await rest()
  const { all } = loudness(...pair)
  const gain = all < silence ? 1 : 10 ** ((level - all) / 20)
  const ends = Math.min(length, long - start)
  const out = Math.round(Math.min(closes, seconds / 4) * rate)
  for (const samples of pair) {
    for (let index = 0; index < ends; index++) samples[index]! *= gain * wish.gain
    if (start > 0) for (let index = 0; index < opens * rate; index++) samples[index]! *= index / (opens * rate)
    for (let index = 0; index < out && ends - 1 - index >= 0; index++)
      samples[ends - 1 - index]! *= Math.sin(((index / out) * Math.PI) / 2) ** 2
  }
  await rest()
  return { pair, key: keyOf(pair) }
}
