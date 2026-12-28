import type { Film, FilmShot } from "../film.js"
import { calm } from "./calm.js"
import { heardOf, type Heard, secondsOf } from "./heard.js"
import { juice } from "./juice.js"
import { type Bus, busOf, type Kit, play } from "./kit.js"
import { glue, limit, loudness, rate } from "./level.js"
import { midnight } from "./midnight.js"
import { type Felt, playMoves } from "./moves.js"
import { drawBed } from "./pad.js"
import { parade } from "./parade.js"
import type { Hit, Part, Track } from "./pen.js"
import { type Plan, planOf } from "./plan.js"
import type { Rest } from "./rest.js"
import { reverb, tidy } from "./room.js"
import type { Cut } from "./song.js"

type Samples = Float32Array<ArrayBuffer>
type Pair = readonly [left: Samples, right: Samples]

const target = -15
const ceiling = 10 ** (-1.4 / 20)
const usual = 0.8
const near = 0.15
const most = 12
const tracks: ReadonlyMap<string, Track> = new Map([
  ["calm", calm],
  ["juice", juice],
  ["midnight", midnight],
  ["parade", parade],
])
const still: Part = { hits: [], dips: [], room: { seconds: 0.9, dark: 0.5, size: 0.7, level: 0.9 } }

const pairOf = (length: number): Pair => [new Float32Array(length), new Float32Array(length)]

function pour([toLeft, toRight]: Pair, [left, right]: Pair, gain: number) {
  if (gain === 0) return
  for (let index = 0; index < toLeft.length; index++) {
    toLeft[index]! += left[index]! * gain
    toRight[index]! += right[index]! * gain
  }
}

function hum({ left, right }: Bus, at: number, { note = 36, len = 1, db }: Hit, beat: number) {
  const step = (2 * Math.PI * 440 * 2 ** ((note - 69) / 12)) / rate
  const length = Math.round(len * beat * rate)
  const start = Math.round(at * rate)
  const gain = 0.34 * 10 ** (db / 20)
  for (let index = Math.max(0, -start); index < length && start + index < left.length; index++) {
    const swell = Math.min(1, index / 300, (length - index) / 1900)
    const wave = Math.sin(index * step)
    const warm = wave + 0.22 * Math.sin(2 * index * step) + 0.12 * wave ** 3
    const value = gain * swell * swell * warm * Math.exp(-index / 40_000)
    left[start + index]! += value
    right[start + index]! += value
  }
}

const early = 190
const turns = 0.75

function duck(gains: Float32Array, at: number, depth: number, back: number) {
  const start = Math.round(at * rate)
  const falls = Math.exp(-1 / (back * rate))
  let less = depth
  for (let index = -early; index < back * 4 * rate && start + index < gains.length; index++) {
    if (index >= 0) less *= falls
    if (start + index < 0) continue
    const gain = 1 - (index < 0 ? depth * (1 + index / early) : less)
    if (gain < gains[start + index]!) gains[start + index] = gain
  }
}

function weigh(stem: Pair, { shots }: Heard, beat: number) {
  if (shots.every(({ bed }) => bed === undefined)) return
  const step = rate * turns * beat
  let [at, now] = [0, shots[0].bed ?? 1]
  for (const [index, { from, beats, bed = 1 }] of shots.entries()) {
    const end = index === shots.length - 1 ? stem[0].length : Math.round((from + beats) * beat * rate)
    for (; at < end; at++) {
      now += Math.max(-1 / step, Math.min(1 / step, bed - now))
      for (const samples of stem) samples[at]! *= now
    }
  }
}

function hush(samples: Float32Array, from: number, to: number) {
  const start = Math.max(0, Math.round(from * rate))
  const end = Math.min(samples.length, Math.round((to - 0.002) * rate))
  for (let index = start; index < end; index++) samples[index]! *= Math.exp(-(index - start) / 850)
  for (let index = end; index < Math.min(samples.length, end + 72); index++) samples[index]! *= (index - end) / 72
}

function fadeOut(samples: Float32Array, seconds: number) {
  const length = Math.min(samples.length, Math.round(Math.min(1.4, Math.max(0.05, seconds * 0.45)) * rate))
  for (let index = 0; index < length; index++)
    samples[samples.length - 1 - index]! *= Math.sin(((index / length) * Math.PI) / 2) ** 2
}

async function strike(kit: Kit, { hits }: Part, beat: number, drums: Bus, tones: Bus, rest: Rest) {
  for (const [index, hit] of hits.entries()) {
    if (index % 40 === 0) await rest()
    const { bus: name, beat: when, ms, len, ...voice } = hit
    const bus = name === "drum" ? drums : tones
    const at = when * beat + ms / 1000
    if (hit.name === "sub") hum(bus, at, hit, beat)
    else play(kit, bus, hit.name, { ...voice, at, ...(len === undefined ? {} : { len: len * beat }) })
  }
}

function roomFor(felt: readonly Felt[], length: number): Float32Array {
  const gains = new Float32Array(length).fill(1)
  for (const { at, power } of felt) duck(gains, at, 0.24 * power, 0.1)
  return gains
}

function behind([left, right]: Pair, felt: readonly Felt[]): Pair {
  const gains = roomFor(felt, left.length)
  return [left.map((value, index) => value * gains[index]!), right.map((value, index) => value * gains[index]!)]
}

function makeRoom(drums: Bus, tones: Bus, { dips }: Part, felt: readonly Felt[], beat: number): Pair {
  const length = drums.left.length
  const [under, gains] = [new Float32Array(length).fill(1), roomFor(felt, length)]
  for (const { beat: at, depth } of dips) duck(under, at * beat, depth, 0.13)
  for (let index = 0; index < length; index++) {
    const all = gains[index]!
    const pitched = all * under[index]!
    tones.left[index] = tones.left[index]! * pitched + drums.left[index]! * all
    tones.right[index] = tones.right[index]! * pitched + drums.right[index]! * all
    tones.send[index]! *= all
  }
  return [tones.left, tones.right]
}

export type Stems = { readonly music: Pair; readonly moves: Pair; readonly gain: number }

async function perform(kit: Kit, heard: Heard, plan: Plan, rest: Rest, cut: Cut | undefined): Promise<Stems> {
  const film = cut === undefined ? heard : { ...heard, key: cut.key, music: "own" }
  const length = Math.round(film.seconds * rate)
  const beat = secondsOf(film, 1)
  const part = (cut === undefined ? tracks.get(film.music)?.(film, plan) : undefined) ?? still
  const send = new Float32Array(length)
  const [drums, tones] = [busOf(length, send), busOf(length, send)]
  await strike(kit, part, beat, drums, tones, rest)
  if (part.bed !== undefined) await drawBed(tones, part.bed, beat, rest)
  await rest()
  const front = busOf(length, new Float32Array(length))
  const felt = await playMoves(kit, film, plan, front, rest)
  await rest()
  const music = cut === undefined ? makeRoom(drums, tones, part, felt, beat) : behind(cut.pair, felt)
  const moves: Pair = [front.left, front.right]
  await rest()
  if (cut === undefined) await reverb(send, ...music, part.room, rest)
  weigh(music, film, beat)
  await reverb(front.send, ...moves, { ...part.room, seconds: Math.min(1.5, part.room.seconds) }, rest)
  for (const stem of cut === undefined ? [music, moves] : [moves])
    for (const samples of stem) {
      tidy(samples, stem === music ? 1.6 : 1, 1.8)
      for (const { from, to } of plan.hushes) hush(samples, from * beat, to * beat)
      fadeOut(samples, (film.end - plan.final) * beat)
      await rest()
    }
  const whole = pairOf(length)
  pour(whole, music, 1)
  pour(whole, moves, 1)
  const { all } = loudness(...whole)
  return { music, moves, gain: all > -70 ? 10 ** (Math.min(target - all, most) / 20) : 1 }
}

const fader = (share = usual) => (share <= 0 ? 0 : (Math.min(1, share) / usual) ** 1.6)

function later([left, right]: Pair, frames: number): Pair {
  for (const samples of [left, right]) {
    samples.copyWithin(frames, 0)
    samples.fill(0, 0, frames)
  }
  return [left, right]
}

export async function mixOf({ music, moves, gain }: Stems, film: Film<FilmShot>, rest: Rest): Promise<Pair> {
  const [first, second] = [fader(film.score?.level?.music), fader(film.score?.level?.moves)]
  const [left, right] = pairOf(music[0].length)
  pour([left, right], music, first)
  pour([left, right], moves, second)
  const loud = loudness(left, right).all + 20 * Math.log10(gain)
  const wanted = Math.min(first === 1 && second === 1 ? target : target + 0.6, loud)
  if (loudness(left, right).all > -70 && wanted > -70) {
    glue(left, right, gain)
    await rest()
    await limit(left, right, 10 ** ((wanted - loudness(left, right).all) / 20), ceiling, rest)
    const miss = wanted - loudness(left, right).all
    if (Math.abs(miss) >= near) await limit(left, right, 10 ** (miss / 20), ceiling, rest)
  }
  return later([left, right], Math.round((0.5 / film.fps) * rate))
}

export const performed = (kit: Kit, film: Film<FilmShot>, rest: Rest, cut?: Cut): Promise<Stems> => {
  const heard = heardOf(film)
  return perform(kit, heard, planOf(heard), rest, cut)
}
