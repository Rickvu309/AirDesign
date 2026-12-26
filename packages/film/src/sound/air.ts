import { clamp } from "../pose/numbers.js"
import { eased } from "../pose/timing.js"
import { type Heard, secondsOf } from "./heard.js"
import type { Bus } from "./kit.js"
import { rate } from "./level.js"
import { diceOf } from "./plan.js"

type Breeze = { readonly loud: number; readonly hz: number; readonly pan: number }
type Wind = {
  readonly from: number
  readonly to: number
  readonly seed: string
  readonly ring: number
  readonly wet: number
}

const block = 64

function wind({ left, right, send }: Bus, { from, to, seed, ring, wet }: Wind, at: (time: number) => Breeze) {
  const start = Math.max(0, Math.round(from * rate))
  const end = Math.min(left.length, Math.round(to * rate))
  const damp = 1 / ring
  let state = 1 + Math.floor(diceOf(seed)() * 2147483646)
  let [l1, l2, r1, r2, onLeft, onRight] = [0, 0, 0, 0, 0, 0]
  const noise = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return state / 2147483648
  }
  for (let opened = start; opened < end; opened += block) {
    const { loud, hz, pan } = at(Math.max(0, opened / rate - from))
    const pull = 2 * Math.sin((Math.PI * Math.min(hz, 7500)) / rate)
    const stepLeft = (loud * Math.sqrt(0.5 * (1 - pan)) - onLeft) / block
    const stepRight = (loud * Math.sqrt(0.5 * (1 + pan)) - onRight) / block
    for (let index = opened; index < Math.min(end, opened + block); index++) {
      l2 += pull * l1
      l1 += pull * (noise() - l2 - damp * l1)
      r2 += pull * r1
      r1 += pull * (noise() - r2 - damp * r1)
      onLeft += stepLeft
      onRight += stepRight
      const [toLeft, toRight] = [l1 * onLeft, r1 * onRight]
      left[index]! += toLeft
      right[index]! += toRight
      send[index]! += (toLeft + toRight) * wet
    }
  }
}

export function puff(bus: Bus, from: number, length: number, db: number, lean: number) {
  const most = 0.55 * 10 ** (db / 20)
  wind(bus, { from, to: from + length, seed: `puff${String(from)}`, ring: 1.1, wet: 0.4 }, (time) => {
    const part = Math.min(1, time / length)
    const swell = part < 0.12 ? (part / 0.12) ** 0.7 : ((1 - part) / 0.88) ** 1.8
    return { loud: most * swell, hz: 700 + 1900 * swell, pan: lean }
  })
}

export function passing(bus: Bus, from: number, length: number, db: number, [start, end]: readonly [number, number]) {
  const most = 0.42 * 10 ** (db / 20)
  wind(bus, { from, to: from + length, seed: `pass${String(from)}`, ring: 0.9, wet: 0.25 }, (time) => {
    const part = Math.min(1, time / length)
    const swell = Math.sin(Math.PI * part ** 0.8) ** 2
    return { loud: most * swell, hz: 320 + 1300 * swell, pan: start + (end - start) * part }
  })
}

export function whistle(bus: Bus, from: number, to: number) {
  wind(bus, { from, to, seed: `fall${String(from)}`, ring: 3, wet: 0.2 }, (time) => {
    const part = time / (to - from)
    return { loud: 0.13 * part * part, hz: 5200 - 4200 * part, pan: 0 }
  })
}

export function riser(bus: Bus, from: number, to: number, key: number, most = 1) {
  const length = Math.round((to - from) * rate)
  const start = Math.round(from * rate)
  const base = 440 * 2 ** ((key - 21) / 12)
  let turned = 0
  for (let index = 0; index < length && start + index < bus.left.length; index++) {
    const part = index / length
    turned += (base * 2 ** (part * part * 0.4 + part * 0.6)) / rate
    const angle = 2 * Math.PI * turned
    const shake = 0.72 + 0.28 * Math.sin(2 * Math.PI * part * part * (length / rate) * 7)
    const loud = 0.042 * part ** 1.5 * Math.min(1, (length - index) / 480) * shake * most
    const voice = (off: number) =>
      loud * (Math.sin(angle * off) + 0.5 * Math.sin(2 * angle * off) + 0.3 * part * Math.sin(3 * angle * off))
    const [toLeft, toRight] = [voice(1), voice(1.004)]
    bus.left[start + index]! += toLeft
    bus.right[start + index]! += toRight
    bus.send[start + index]! += (toLeft + toRight) * 0.25
  }
  wind(bus, { from, to, seed: `rise${String(from)}`, ring: 2, wet: 0.2 }, (time) => {
    const part = time / (to - from)
    return { loud: 0.25 * part ** 2.2 * most, hz: 350 * 2 ** (4 * part), pan: Math.sin(part * 9) * 0.4 }
  })
}

export function thump(bus: Bus, at: number, db: number, key: number) {
  const low = 440 * 2 ** ((key - 45 + (key > 5 ? 0 : 12)) / 12)
  const length = Math.round(1.1 * rate)
  const start = Math.round(at * rate)
  const loud = 0.36 * 10 ** (db / 20) * Math.SQRT1_2
  for (let index = Math.max(0, -start); index < length && start + index < bus.left.length; index++) {
    const time = index / rate
    const turned = low * time + low * 0.08 * (1 - Math.exp(-time / 0.05))
    const fade = Math.exp(-time / 0.3) * Math.min(1, time / 0.002) * Math.min(1, (length - index) / 4000)
    const value = loud * Math.tanh(1.5 * Math.sin(2 * Math.PI * turned)) * fade
    bus.left[start + index]! += value
    bus.right[start + index]! += value
  }
}

const near = 0.004

export function cameraAir(bus: Bus, film: Heard) {
  const shots = film.shots.map(({ from, beats, travel, ease, turns }) => {
    const seconds = secondsOf(film, beats)
    return {
      from: secondsOf(film, from),
      seconds,
      ease,
      side: turns < 0 ? -1 : 1,
      speed: travel / Math.max(0.2, seconds),
    }
  })
  let at = 0
  wind(bus, { from: 0, to: film.seconds, seed: "air", ring: 0.75, wet: 0.1 }, (time) => {
    while (at < shots.length - 1 && time >= shots[at + 1]!.from) at++
    const { from, seconds, ease, side, speed } = shots[at]!
    const part = clamp((time - from) / seconds)
    const [before, after] = [Math.max(0, part - near), Math.min(1, part + near)]
    const slope = (eased(ease, after) - eased(ease, before)) / (after - before)
    const moved = Math.max(0, speed * slope)
    const push = moved / (moved + 0.9)
    return { loud: 0.012 + 0.25 * push ** 1.5, hz: 260 + 2700 * push ** 1.4, pan: side * (part - 0.5) * 0.9 * push }
  })
}
