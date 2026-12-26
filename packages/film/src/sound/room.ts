import { rate } from "./level.js"
import type { Rest } from "./rest.js"

const lines = 16
const longest = 8192
const smears = [
  [149, 0.62],
  [223, 0.62],
  [389, 0.6],
  [557, 0.6],
] as const

export type Room = {
  readonly seconds: number
  readonly dark: number
  readonly size: number
  readonly level: number
}

type Samples = Float32Array

function echoOf({ seconds, dark, size }: Room, gain: number) {
  const length = Int32Array.from({ length: lines }, (_, line) =>
    Math.min(longest - 1, Math.round(size * rate * 0.0193 * 1.1135 ** line) | 1),
  )
  const keep = Float64Array.from(length, (delay) => 10 ** ((-3 * delay) / (seconds * rate)))
  const store = new Float32Array(lines * longest)
  const low = new Float64Array(lines)
  const damp = 1 - 0.62 * dark
  const smear = smears.map(([delay, share]) => ({
    delay: Math.round(delay * (0.7 + 0.3 * size)),
    share,
    held: new Float32Array(1024),
  }))
  const high = Math.exp((-2 * Math.PI * 240) / rate)
  let [h1, h2, p1, p2] = [0, 0, 0, 0]
  return (send: Samples, left: Samples, right: Samples, from: number, to: number) => {
    for (let index = from; index < to; index++) {
      const value = send[index]! + 1e-18
      h1 = high * (h1 + value - p1)
      p1 = value
      h2 = high * (h2 + h1 - p2)
      p2 = h1
      let now = h2
      for (const { delay, share, held } of smear) {
        const out = held[(index - delay) & 1023]! - share * now
        held[index & 1023] = now + share * out
        now = out
      }
      const at = index & (longest - 1)
      let [sum, toLeft, toRight] = [0, 0, 0]
      for (let line = 0, start = 0; line < lines; line++, start += longest) {
        const heard = store[start + ((at - length[line]!) & (longest - 1))]! * keep[line]!
        const soft = (low[line]! += damp * (heard - low[line]!))
        sum += soft
        if (line & 1) toRight += line & 2 ? soft : -soft
        else toLeft += line & 2 ? -soft : soft
      }
      const back = (sum * -2) / lines
      for (let line = 0, start = at; line < lines; line++, start += longest)
        store[start] = low[line]! + back + (line & 4 ? -now : now)
      left[index]! += toLeft * gain
      right[index]! += toRight * gain
    }
  }
}

const gains = new Map<string, number>()

function gainOf(room: Room): number {
  const key = JSON.stringify(room)
  const known = gains.get(key)
  if (known !== undefined) return known
  const clap = new Float32Array(Math.round(room.seconds * rate * 0.6))
  clap[0] = 1
  const [left, right] = [new Float32Array(clap.length), new Float32Array(clap.length)]
  echoOf(room, 1)(clap, left, right, 0, clap.length)
  let energy = 0
  for (let index = 0; index < left.length; index++) energy += left[index]! ** 2 + right[index]! ** 2
  const gain = (0.9 * room.level * Math.SQRT2) / Math.sqrt(energy)
  gains.set(key, gain)
  return gain
}

export async function reverb(send: Samples, left: Samples, right: Samples, room: Room, rest: Rest) {
  const echo = echoOf(room, gainOf(room))
  for (let from = 0; from < send.length; from += rate) {
    echo(send, left, right, from, Math.min(send.length, from + rate))
    await rest()
  }
}

type Curve = readonly [b0: number, b1: number, b2: number, a0: number, a1: number, a2: number]

function pass(samples: Samples, [b0, b1, b2, a0, a1, a2]: Curve) {
  const [n0, n1, n2, d1, d2] = [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]
  let [z1, z2] = [0, 0]
  for (let index = 0; index < samples.length; index++) {
    const value = samples[index]! + 1e-18
    const out = n0 * value + z1
    z1 = n1 * value - d1 * out + z2
    z2 = n2 * value - d2 * out
    samples[index] = out
  }
}

const turnAt = (hz: number) => {
  const angle = (2 * Math.PI * hz) / rate
  return { cos: Math.cos(angle), sin: Math.sin(angle) }
}

function highPass(hz: number): Curve {
  const { cos, sin } = turnAt(hz)
  const alpha = sin / Math.SQRT2
  return [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha]
}

function bell(hz: number, db: number): Curve {
  const { cos, sin } = turnAt(hz)
  const alpha = sin / 1.6
  const lift = 10 ** (db / 40)
  return [1 + alpha * lift, -2 * cos, 1 - alpha * lift, 1 + alpha / lift, -2 * cos, 1 - alpha / lift]
}

function shelf(hz: number, db: number): Curve {
  const { cos, sin } = turnAt(hz)
  const lift = 10 ** (db / 40)
  const alpha = Math.SQRT2 * sin * Math.sqrt(lift)
  const [more, less] = [lift + 1, lift - 1]
  return [
    lift * (more + less * cos + alpha),
    -2 * lift * (less + more * cos),
    lift * (more + less * cos - alpha),
    more - less * cos + alpha,
    2 * (less - more * cos),
    more - less * cos - alpha,
  ]
}

export function tidy(samples: Samples, shine: number, mud: number) {
  pass(samples, highPass(27))
  pass(samples, bell(320, -mud))
  pass(samples, shelf(7500, shine))
}
