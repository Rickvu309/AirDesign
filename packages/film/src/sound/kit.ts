import { loudness, rate } from "./level.js"

type Take = {
  readonly samples: Float32Array
  readonly before: number
  readonly gain: number
  readonly note: number
}
export type Kit = { readonly takes: ReadonlyMap<string, readonly Take[]>; readonly shaped: Map<string, Float32Array> }
export type Index = {
  readonly files: readonly string[]
  readonly takes: Readonly<Record<string, readonly (readonly number[])[]>>
}

const clickAt = 0.03
const mostShaped = 1200

function clickIn(sheet: Float32Array): number {
  let at = 0
  for (let index = 0; index < rate * 0.09; index++) if (Math.abs(sheet[index]!) > Math.abs(sheet[at]!)) at = index
  return at - Math.round(clickAt * rate)
}

function drawn(seconds: number, valueAt: (time: number) => number): readonly Take[] {
  const length = Math.round(seconds * rate)
  const samples = Float32Array.from(
    { length },
    (_, index) => valueAt(index / rate) * Math.min(1, (length - index) / 960),
  )
  return [{ samples, before: 0, gain: 10 ** ((-18.691 - loudness(samples, samples).max) / 20), note: 0 }]
}

const falling = (time: number, high: number, low: number, fall: number) =>
  Math.sin(2 * Math.PI * (low * time + (high - low) * fall * (1 - Math.exp(-time / fall))))
const driven = (value: number, hard: number) => Math.tanh(value * hard) / Math.tanh(hard)
const struck = (time: number, rise: number, fade: number) => Math.exp(-time / fade) * Math.min(1, time / rise)

export function kitFrom({ takes }: Index, sheets: readonly Float32Array[]): Kit {
  const shifts = sheets.map(clickIn)
  const recorded = Object.entries(takes).map(([name, rows]) => {
    const cut = rows.map(([file = 0, start = 0, seconds = 0, before = 0, gain = 1, note = 0]): Take => {
      const from = Math.max(0, Math.round(start * rate) + shifts[file]!)
      const samples = sheets[file]!.slice(from, from + Math.round(seconds * rate))
      return { samples, before: Math.round(before * rate), gain, note }
    })
    return [name, cut] as const
  })
  return {
    takes: new Map([
      ...recorded,
      ["kick", drawn(0.34, (time) => driven(falling(time, 210, 52, 0.022) * struck(time, 0.0006, 0.095), 1.6))],
      ["thud", drawn(0.7, (time) => driven(falling(time, 130, 44, 0.035) * struck(time, 0.001, 0.2), 1.4))],
    ]),
    shaped: new Map(),
  }
}

export type Voice = {
  readonly at: number
  readonly db: number
  readonly pan?: number
  readonly note?: number
  readonly rate?: number
  readonly soft?: number
  readonly wet?: number
  readonly len?: number
  readonly turn?: number
}

export type Bus = {
  readonly left: Float32Array<ArrayBuffer>
  readonly right: Float32Array<ArrayBuffer>
  readonly send: Float32Array<ArrayBuffer>
}

export const busOf = (length: number, send: Float32Array<ArrayBuffer>): Bus => ({
  left: new Float32Array(length),
  right: new Float32Array(length),
  send,
})

function nearest(takes: readonly Take[], note: number): readonly Take[] {
  const best = Math.min(...takes.map((take) => Math.abs(take.note - note)))
  return takes.filter((take) => Math.abs(take.note - note) < best + 0.7)
}

function sped(samples: Float32Array, speed: number): Float32Array {
  const length = Math.max(0, Math.floor((samples.length - 3) / speed))
  if (speed === 1) return samples.slice(0, length)
  const out = new Float32Array(length)
  for (let index = 0; index < length; index++) {
    const place = index * speed
    const at = Math.floor(place)
    const part = place - at
    const [a, b, c, d] = [at > 0 ? samples[at - 1]! : 0, samples[at]!, samples[at + 1]!, samples[at + 2]!]
    const first = 0.5 * (c - a)
    const third = 0.5 * (d - a) + 1.5 * (b - c)
    out[index] = ((third * part + c - b - first - third) * part + first) * part + b
  }
  return out
}

function soften(samples: Float32Array, hz: number) {
  const warp = Math.tan((Math.PI * Math.min(hz, 20_000)) / rate)
  const whole = 1 / (1 + Math.SQRT2 * warp + warp * warp)
  const b0 = warp * warp * whole
  const a1 = 2 * (warp * warp - 1) * whole
  const a2 = (1 - Math.SQRT2 * warp + warp * warp) * whole
  let [z1, z2] = [0, 0]
  for (let index = 0; index < samples.length; index++) {
    const value = samples[index]!
    const out = b0 * value + z1
    z1 = 2 * b0 * value - a1 * out + z2
    z2 = b0 * value - a2 * out
    samples[index] = out
  }
}

function shapedOf({ shaped }: Kit, key: string, { samples }: Take, speed: number, soft: number): Float32Array {
  if (speed === 1 && soft === 0) return samples
  const known = shaped.get(key)
  if (known !== undefined) return known
  const made = sped(samples, speed)
  if (soft > 0) soften(made, soft)
  if (shaped.size > mostShaped) shaped.clear()
  shaped.set(key, made)
  return made
}

type Place = {
  readonly start: number
  readonly gain: number
  readonly pan: number
  readonly wet: number
  readonly damp?: number
}

const damped = 1680

function addTo({ left, right, send }: Bus, samples: Float32Array, { start, gain, pan, wet, damp = Infinity }: Place) {
  const angle = (Math.max(-1, Math.min(1, pan)) + 1) * 0.25 * Math.PI
  const [toLeft, toRight] = [gain * Math.cos(angle), gain * Math.sin(angle)]
  const end = Math.min(samples.length, damp + damped, left.length - start)
  for (let index = Math.max(0, -start); index < end; index++) {
    const fade = index < damp ? 1 : (1 - (index - damp) / damped) ** 2
    const value = samples[index]! * fade
    left[start + index]! += value * toLeft
    right[start + index]! += value * toRight
    send[start + index]! += value * gain * wet
  }
}

export function play(kit: Kit, bus: Bus, name: string, voice: Voice) {
  const takes = kit.takes.get(name)
  if (takes === undefined) throw new Error(`the kit has no ${name}`)
  const { at, db, pan = 0, note, soft = 0, wet = 0, len, turn = 0 } = voice
  const some = note === undefined ? takes : nearest(takes, note)
  const take = some[turn % some.length]!
  const bend = 12 * Math.log2(voice.rate ?? 1) + (note === undefined ? 0 : note - take.note)
  const steps = Math.round(20 * bend) / 20
  const speed = 2 ** (steps / 12)
  const dull = Math.round(soft / 200) * 200
  const samples = shapedOf(
    kit,
    `${name}${String(takes.indexOf(take))}|${String(steps)}|${String(dull)}`,
    take,
    speed,
    dull,
  )
  const before = Math.round(take.before / speed)
  addTo(bus, samples, {
    start: Math.round(at * rate) - before,
    gain: take.gain * 10 ** (db / 20),
    pan,
    wet,
    ...(len === undefined ? {} : { damp: Math.round(len * rate) + before }),
  })
}
