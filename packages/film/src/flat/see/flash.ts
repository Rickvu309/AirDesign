import { flashWatch } from "../../keep/flash-watch.js"
import { bytesIn, type Grid, gridFor } from "../../keep/glance.js"
import type { Glance } from "./calm.js"

const limits = { over: 3, partly: 3, slow: false } as const
const first = { over: 2.5, partly: 2.5, slow: false } as const
const sure = 6
const shades = Float32Array.from({ length: 256 }, (_, value) => {
  const light = value / 255
  return light <= 0.04045 ? light / 12.92 : ((light + 0.055) / 1.055) ** 2.4
})

type Size = { readonly width: number; readonly height: number }
type Shown = {
  readonly shot: number
  readonly id: string
  readonly beats: number
  readonly stirs: readonly { readonly start: number; readonly end: number }[]
  readonly turns: readonly number[]
}
type Moment = { readonly shot: string; readonly beat: number }
type Flash = { readonly from: Moment; readonly to: Moment; readonly count: number }
export type Flashes = { readonly found: readonly Flash[]; readonly until?: Moment }

function lightIn(glance: Glance, { width, height }: Size, { wide, high }: Grid): Uint8Array {
  const light = new Uint8Array(bytesIn({ wide, high }))
  const stored = (value: number) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, value))))
  for (let cell = 0; cell < wide * high; cell += 1) {
    const [column, row] = [cell % wide, Math.floor(cell / wide)]
    const [left, top] = [Math.floor((column * width) / wide), Math.floor((row * height) / high)]
    const right = Math.max(left + 1, Math.floor(((column + 1) * width) / wide))
    const foot = Math.max(top + 1, Math.floor(((row + 1) * height) / high))
    let [red, green, blue] = [0, 0, 0]
    for (let y = top; y < foot; y += 1)
      for (let x = left; x < right; x += 1) {
        const at = (y * width + x) * 4
        red += shades[glance[at]!]!
        green += shades[glance[at + 1]!]!
        blue += shades[glance[at + 2]!]!
      }
    const count = (right - left) * (foot - top)
    const all = red + green + blue
    light[cell * 2] = stored((0.2126 * red + 0.7152 * green + 0.0722 * blue) / count)
    light[cell * 2 + 1] = all > 0.01 * count && red >= 0.8 * all ? stored((2 * red - all) / count) : 0
  }
  return light
}

function framesOf(shots: readonly Shown[], step: number) {
  const frames: { readonly at: Moment; readonly shot: number; readonly moves: boolean; readonly gap: boolean }[] = []
  let start = 0
  for (const [order, { shot, id, beats, stirs, turns }] of shots.entries()) {
    if (order > 0 && shot !== shots[order - 1]!.shot + 1) {
      frames.push({ at: { shot: id, beat: 0 }, shot, moves: false, gap: true })
      start = frames.length * step
    }
    const opens = frames.length
    for (let beat = opens * step - start; beat < beats; beat = frames.length * step - start) {
      const moves =
        frames.length === opens ||
        stirs.some((one) => beat > one.start && beat <= one.end + step) ||
        turns.some((at) => beat > at - step && beat < at + 2 * step)
      frames.push({ at: { shot: id, beat }, shot, moves, gap: false })
    }
    start += beats
  }
  return frames
}

export function flashesIn(
  shots: readonly Shown[],
  glance: (shot: number, beat: number, fine: boolean) => Glance,
  size: Size,
  { bpm, fps, late }: { readonly bpm: number; readonly fps: number; readonly late: (share: number) => boolean },
): Flashes {
  const grid = gridFor(size.width, size.height)
  const frames = framesOf(shots, bpm / 60 / fps)
  const lights: Uint8Array[] = []
  let until: number | undefined

  function look(isFine: (frame: number) => boolean, end: number, time: number, rule: typeof limits | typeof first) {
    const watch = flashWatch(grid, fps, rule)
    for (const [index, { at, shot, moves, gap }] of frames.slice(0, end).entries()) {
      if (gap) {
        watch.miss(1)
        continue
      }
      const fine = isFine(index)
      if (moves && (fine || lights[index] === undefined)) {
        if (late(time)) {
          until = index
          break
        }
        lights[index] = lightIn(glance(shot, at.beat, fine), size, grid)
      }
      if (!moves) lights[index] = lights[index - 1]!
      watch.add(lights[index]!)
    }
    return watch.end().found
  }

  const rough = look(() => false, frames.length, 0.6, first)
  const near = (frame: number) => rough.some(({ from, to }) => frame >= from - fps && frame <= to + fps)
  const fine = rough.length === 0 ? [] : look(near, until ?? frames.length, 1, limits)
  const [end, last] = [until ?? frames.length, fine.at(-1)?.to ?? -1]
  const found = [...fine, ...rough.filter(({ from, to, count }) => to >= end && from > last && count >= sure)]
  const told = found.map(({ from, to, count }) => ({ from: frames[from]!.at, to: frames[to]!.at, count }))
  return { found: told, ...(until === undefined ? {} : { until: frames[until]!.at }) }
}
