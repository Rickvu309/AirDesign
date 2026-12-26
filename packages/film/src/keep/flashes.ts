import { bytesIn, type Grid, gridFor, share } from "./glance.js"
import type { Piece, Quality } from "./pieces.js"
import { glancesOf } from "./store.js"

export type Flash = {
  readonly from: number
  readonly to: number
  readonly count: number
  readonly red: boolean
  readonly everywhere: boolean
}
export type Flashing = { readonly seen: number; readonly found: readonly Flash[] }

const warns = 2.5
const leastArea = 0.25
const mostHeld = 200
const kinds = [
  { red: false, step: 0.1, darkest: 0.8 },
  { red: true, step: 20 / 320, darkest: 2 },
] as const

type Swing = { readonly frame: number; readonly begun: number; readonly up: boolean; readonly turned: Int32Array }
type Settled = Swing & { readonly at: number; readonly after: readonly number[] }
type Part = {
  readonly cells: Uint16Array
  readonly last: [number, number]
  serial: number
  growing: Swing[]
  settled: Settled[]
}

function partsOf({ wide, high }: Grid): Part[] {
  const cut = (x: number, y: number, across: number, down: number): Part => ({
    cells: Uint16Array.from({ length: across * down }, (_, at) => {
      return (y + Math.floor(at / across)) * wide + x + (at % across)
    }),
    last: [-1, -1],
    serial: 0,
    growing: [],
    settled: [],
  })
  const [across, down] = [Math.ceil(wide / 3), Math.ceil(high / 3)]
  const corners = Array.from({ length: 25 }, (_, at) => {
    const [x, y] = [((at % 5) * (wide - across)) / 4, (Math.floor(at / 5) * (high - down)) / 4]
    return cut(Math.round(x), Math.round(y), across, down)
  })
  return [cut(0, 0, wide, high), ...corners]
}

function follows(one: Int32Array, other: Int32Array): boolean {
  const enough = one.length * leastArea
  let both = 0
  for (let at = 0; at < one.length; at++) if (one[at]! >= 0 && one[at]! < other[at]! && ++both >= enough) return true
  return false
}

function longestTo(swings: readonly Settled[]) {
  const first = swings[0]!.at
  const counts = new Uint16Array(swings.length)
  const froms = new Int32Array(swings.length)
  for (let at = 0; at < swings.length; at++) {
    const { frame, after } = swings[at]!
    counts[at] = 1
    froms[at] = frame
    for (const serial of after) {
      const before = serial - first
      if (before < 0 || counts[before]! < counts[at]!) continue
      counts[at] = counts[before]! + 1
      froms[at] = froms[before]!
    }
  }
  return { count: counts.at(-1)! / 2, from: froms.at(-1)! }
}

function watched(
  grid: Grid,
  fps: number,
  { red, step, darkest }: (typeof kinds)[number],
  tell: (flash: Flash) => void,
) {
  const count = grid.wide * grid.high
  const peak = new Float32Array(count)
  const way = new Int8Array(count)
  const when = [new Int32Array(count).fill(-1e6), new Int32Array(count).fill(-1e6)] as const
  const newest: [number, number] = [-1e6, -1e6]
  const near = Math.max(1, Math.round(fps / 12))
  const second = Math.round(fps)
  const parts = partsOf(grid)
  const offset = red ? 1 : 0
  let first = true

  function turn(cell: number, up: 0 | 1, frame: number, value: number) {
    const now = up === 1 ? 1 : -1
    if (way[cell] !== now) {
      when[up][cell] = frame
      newest[up] = frame
    }
    way[cell] = now
    peak[cell] = value
  }

  function follow(frame: number, glance: Uint8Array) {
    for (let cell = 0; cell < count; cell++) {
      const value = share[glance[cell * 2 + offset]!]!
      const held = peak[cell]!
      if (first) peak[cell] = value
      else if (value - held >= step && held < darkest) turn(cell, 1, frame, value)
      else if (held - value >= step && value < darkest) turn(cell, 0, frame, value)
      else if (way[cell] === 1 ? value > held : way[cell] === -1 && value < held) peak[cell] = value
    }
    first = false
  }

  function settle(part: Part, before: number) {
    if (part.growing.length === 0 || part.growing[0]!.frame > before) return
    for (const swing of part.growing.filter(({ frame }) => frame <= before)) {
      const recent = part.settled.filter(({ frame }) => frame > swing.frame - second)
      const after = recent
        .filter(({ up, turned }) => up !== swing.up && follows(turned, swing.turned))
        .map(({ at }) => at)
      part.settled = [...recent, { ...swing, at: part.serial++, after }]
      if (part.settled.length / 2 <= warns) continue
      const { count, from } = longestTo(part.settled)
      if (count > warns) tell({ from, to: swing.frame, count, red, everywhere: part === parts[0] })
    }
    part.growing = part.growing.filter(({ frame }) => frame > before)
  }

  function swingIn({ cells, last, growing }: Part, up: 0 | 1, frame: number) {
    if (newest[up] !== frame) return
    const turned = when[up]
    const since = Math.max(frame - near, last[up])
    let hits = 0
    for (let at = 0; at < cells.length; at++) if (turned[cells[at]!]! > since) hits++
    if (hits >= cells.length * leastArea) {
      const held = Int32Array.from(cells, (cell) => (turned[cell]! > since ? turned[cell]! : -1))
      const begun = held.reduce((least, at) => (at >= 0 && at < least ? at : least), frame)
      growing.push({ frame, begun, up: up === 1, turned: held })
      last[up] = frame
      return
    }
    const open = growing.findLast((swing) => swing.up === (up === 1))
    if (open === undefined || frame - open.begun >= near) return
    for (let at = 0; at < cells.length; at++) if (turned[cells[at]!] === frame) open.turned[at] = frame
  }

  return {
    add(frame: number, glance: Uint8Array) {
      follow(frame, glance)
      for (const part of parts) {
        settle(part, frame - near)
        swingIn(part, 0, frame)
        swingIn(part, 1, frame)
      }
    },
    end() {
      for (const part of parts) settle(part, Infinity)
    },
  }
}

export function flashWatch(grid: Grid, fps: number) {
  let found: Flash[] = []
  let frame = 0
  let seen = 0
  const tell = (flash: Flash) => {
    found.push(flash)
    if (found.length > mostHeld) found = merged(found)
  }
  const fresh = () => kinds.map((kind) => watched(grid, fps, kind, tell))
  let watches = fresh()
  const rest = () => {
    for (const watch of watches) watch.end()
  }
  return {
    add(glance: Uint8Array) {
      for (const watch of watches) watch.add(frame, glance)
      frame++
      seen++
    },
    miss(frames: number) {
      rest()
      watches = fresh()
      frame += frames
    },
    end(): Flashing {
      rest()
      return { seen: frame === 0 ? 0 : seen / frame, found: merged(found) }
    },
  }
}

function merged(found: readonly Flash[]): Flash[] {
  const spans: Flash[] = []
  for (const flash of found.toSorted((one, other) => one.from - other.from)) {
    const last = spans.at(-1)
    if (last === undefined || flash.from > last.to) spans.push(flash)
    else
      spans[spans.length - 1] = {
        from: last.from,
        to: Math.max(last.to, flash.to),
        count: Math.max(last.count, flash.count),
        red: last.red || flash.red,
        everywhere: last.everywhere || flash.everywhere,
      }
  }
  return spans
}

export async function flashesAcross(pieces: readonly Piece[], { width, height }: Quality, fps: number) {
  const grid = gridFor(width, height)
  const bytes = bytesIn(grid)
  const watch = flashWatch(grid, fps)
  for (const { key, frames } of pieces) {
    const glances = await glancesOf(key)
    if (glances === null || glances.length < frames * bytes) watch.miss(frames)
    else for (let frame = 0; frame < frames; frame++) watch.add(glances.subarray(frame * bytes, (frame + 1) * bytes))
  }
  return watch.end()
}
