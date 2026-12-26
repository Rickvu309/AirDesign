import type { Bus } from "./kit.js"
import { rate } from "./level.js"
import type { Rest } from "./rest.js"

export type Pad = {
  readonly at: number
  readonly beats: number
  readonly notes: readonly number[]
}
export type Bed = {
  readonly pads: readonly Pad[]
  readonly breath: (beat: number) => { readonly loud: number; readonly open: number }
}

const block = 256
const crossed = 0.9
const apart = 0.0018
const level = 0.06

const rise = (seconds: number, long: number) => Math.sin((Math.min(1, Math.max(0, seconds / long)) * Math.PI) / 2)

export async function drawBed(bus: Bus, { pads, breath }: Bed, beat: number, rest: Rest) {
  const { left, right, send } = bus
  for (const { at, beats, notes } of pads) {
    const first = Math.max(0, Math.round((at * beat - crossed / 2) * rate))
    const end = Math.min(left.length, Math.round(((at + beats) * beat + crossed / 2) * rate))
    for (const [index, note] of notes.entries()) {
      await rest()
      const hz = 440 * 2 ** ((note - 69) / 12)
      const wide = index === 0 ? 0 : (index % 2 === 0 ? 1 : -1) * 0.5
      for (const side of [-1, 1]) {
        const step = (2 * Math.PI * hz * (1 + side * apart)) / rate
        const pan = ((Math.max(-1, Math.min(1, wide + side * 0.35)) + 1) * Math.PI) / 4
        let turned = (index * 1.7 + side) % 6.28
        let [a, b, c, d] = [0, 0, 0, 0]
        const [toLeft, toRight] = [Math.cos(pan), Math.sin(pan)]
        for (let opened = first; opened < end; opened += block) {
          const seconds = opened / rate
          const { loud, open } = breath(seconds / beat)
          const shaped = rise(seconds - first / rate, crossed) * rise(end / rate - seconds, crossed)
          const whole = level * loud * shaped * (note < 50 ? 1.2 : (62 / note) ** 1.5)
          const duller = 0.16 + 0.34 * open
          const slopes = [whole, (whole * duller) / 2, (whole * duller ** 2) / 3, (whole * duller ** 3) / 4] as const
          const [da, db, dc, dd] = [slopes[0] - a, slopes[1] - b, slopes[2] - c, slopes[3] - d].map(
            (far) => far / block,
          )
          for (let sample = opened; sample < Math.min(end, opened + block); sample++) {
            const one = Math.sin(turned)
            const turn = 2 * Math.cos(turned)
            const two = turn * one
            const three = turn * two - one
            const value = a * one + b * two + c * three + d * (turn * three - two)
            a += da!
            b += db!
            c += dc!
            d += dd!
            turned += step
            left[sample]! += value * toLeft
            right[sample]! += value * toRight
            send[sample]! += value * 0.3
          }
        }
      }
    }
  }
}
