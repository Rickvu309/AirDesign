import { edgesAt } from "./outline.js"
import { around, lid, type Seen, type Quarters, weightsOf } from "./loft.js"
import { cells } from "./distance.js"

const wide = 4096
const high = 1024
const leastShare = 0.004
const inset = 0.004

type Pixels = Pick<ImageData, "data" | "width">

function readInto(into: Float64Array, { data, width }: Pixels, x: number, y: number, share: number) {
  const [X, Y] = [Math.min(width - 1.001, Math.max(0, x)), Math.min(width - 1.001, Math.max(0, y))]
  const [column, row] = [Math.floor(X), Math.floor(Y)]
  const [a, b] = [X - column, Y - row]
  const at = (row * width + column) * 4
  const below = at + width * 4
  const parts = [(1 - a) * (1 - b) * share, a * (1 - b) * share, (1 - a) * b * share, a * b * share] as const
  for (let part = 0; part < 3; part++)
    into[part]! +=
      data[at + part]! * parts[0] +
      data[at + 4 + part]! * parts[1] +
      data[below + part]! * parts[2] +
      data[below + 4 + part]! * parts[3]
}

const offAt = (side: number, [across, ahead]: readonly [number, number]) => [across, -ahead, -across, ahead][side]!

type Line = { readonly start: number; readonly along: number; readonly y: number }

function lineIn({ outline, flipped }: Seen, width: number, share: number): Line {
  const size = width / cells
  const [from, to] = edgesAt(outline, share)
  const half = (to - from) / 2 - inset
  return {
    start: (outline.middle + ((from + to) / 2) * outline.tall) * size,
    along: (flipped ? -half : half) * outline.tall * size,
    y: (outline.top + (inset + share * (1 - 2 * inset)) * outline.tall) * size,
  }
}

const looks = 96
const steps = Array.from({ length: 9 }, (_, at) => (at - 4) * 0.05)
const leastDrawn = 60

function withoutSlope(values: Float64Array): Float64Array {
  const spread = steps.reduce((sum, step) => sum + step * step, 0)
  return values.map((value, at) => {
    const place = at % steps.length
    const row = values.subarray(at - place, at - place + steps.length)
    const middle = row.reduce((sum, near) => sum + near, 0) / steps.length
    const slope = row.reduce((sum, near, step) => sum + near * steps[step]!, 0) / spread
    return value - middle - slope * steps[place]!
  })
}

function alike(one: Float64Array, other: Float64Array): number {
  const [near, far] = [withoutSlope(one), withoutSlope(other)]
  const times = (a: Float64Array, b: Float64Array) => a.reduce((sum, value, at) => sum + value * b[at]!, 0)
  const [own, theirs] = [times(near, near), times(far, far)]
  return Math.min(own, theirs) < leastDrawn * one.length ? 0 : times(near, far) / Math.sqrt(own * theirs)
}

function agreement(quarters: Quarters, pictures: readonly Pixels[], square: number): number {
  const colour = new Float64Array(3)
  const found: number[] = []
  for (let corner = 0; corner < 4; corner++) {
    const pair = [corner, (corner + 1) % 4].map((side) => ({ side, seen: quarters[side] ?? null }))
    const values = pair.map(({ side, seen }) => {
      if (seen === null || seen.flipped) return null
      const from = pictures[seen.at]!
      return Float64Array.from({ length: looks * steps.length }, (_, at) => {
        const { place } = around(square, (corner + 0.5 + steps[at % steps.length]!) / 4)
        const { start, along, y } = lineIn(seen, from.width, (Math.floor(at / steps.length) + 0.5) / looks)
        readInto(colour.fill(0), from, start + along * offAt(side, place), y, 1)
        return colour[0]! + colour[1]! + colour[2]!
      })
    })
    if (values[0] != null && values[1] != null) found.push(alike(values[0], values[1]))
  }
  return found.length === 0 ? 0 : found.reduce((sum, each) => sum + each, 0) / found.length
}

const [roundest, squarest] = [2.4, 16]
const mostOval = 1.12

export function squareOf(quarters: Quarters, pictures: readonly Pixels[], turned: boolean): number {
  const [across, deep] = [quarters[0], quarters[1]].map(({ outline }) => outline.wide / outline.tall) as [
    number,
    number,
  ]
  const evenly = Math.max(across / deep, deep / across) < mostOval
  const scores = [2, 2.6, squarest].map((square) => agreement(quarters, pictures, square)) as [number, number, number]
  const round = Math.max(scores[0], scores[1])
  if (evenly && (turned || (round > 0.45 && round > scores[2] + 0.25))) return 2
  const full = Math.max(...quarters.map((seen) => seen?.outline.full ?? 0))
  return Math.min(squarest, Math.max(roundest, 0.97 / Math.sqrt(Math.max(1e-6, 1 - full))))
}

const nearEnd = 0.7
const lidFrom = 0.03
const slopeTo = 0.08

type Size = { readonly wide: number; readonly high: number }
type Reads = readonly (readonly [off: number, share: number])[]

function readsAt(seen: Seen | null, side: number, off: number): Reads {
  if (seen === null)
    return [
      [-nearEnd, (1 + off) / 2],
      [nearEnd, (1 - off) / 2],
    ]
  return [[seen.flipped ? (side === 1 ? nearEnd : -nearEnd) : off, 1]]
}

function fadeAt({ outline }: Seen, share: number, from: number): number {
  const widthAt = (at: number) => {
    const [left, right] = edgesAt(outline, at)
    return right - left
  }
  const t = Math.min(1, Math.max(0, (0.98 - widthAt(share) / widthAt(from)) / 0.12))
  return t * t * (3 - 2 * t)
}

function meanOf(front: Seen, from: Pixels, share: number): readonly number[] {
  const { start, along, y } = lineIn(front, from.width, share)
  const mean = new Float64Array(3)
  for (let at = 0; at < looks; at++)
    readInto(mean, from, start + along * (((at + 0.5) / looks) * 1.8 - 0.9), y, 1 / looks)
  return [...mean]
}

export function paintsAround(
  quarters: Quarters,
  pictures: readonly Pixels[],
  soft: Pixels,
  square: number,
  { wide, high }: Size,
): Uint8ClampedArray<ArrayBuffer> {
  const [front] = quarters
  const ways = Array.from({ length: wide }, (_, at) => {
    const { place, out } = around(square, (at + 0.5) / wide)
    const used = weightsOf(out).flatMap((share, side) => (share < leastShare ? [] : [{ side, share }]))
    const all = used.reduce((sum, { share }) => sum + share, 0)
    return used.flatMap(({ side, share }) =>
      readsAt(quarters[side]!, side, offAt(side, place)).map(([off, part]) => ({
        side,
        off,
        share: (share * part) / all,
      })),
    )
  })
  const views = quarters.map((seen) =>
    seen === null || seen.flipped ? { seen: front, from: soft } : { seen, from: pictures[seen.at]! },
  )
  const paints = new Uint8ClampedArray(wide * high * 4)
  const colour = new Float64Array(3)
  const lids = [lidFrom, 1 - lidFrom].map((share) => meanOf(front, pictures[front.at]!, share))
  for (let row = 0; row < high; row++) {
    const share = (row / (high - 1) - lid) / (1 - 2 * lid)
    const below = share > 0.5
    const end = below ? 1 - share : share
    const fade = end < 0 ? 1 : end > slopeTo ? 0 : fadeAt(front, share, below ? 1 - slopeTo : slopeTo)
    const cover = lids[below ? 1 : 0]!
    const lines = views.map(({ seen, from }) => lineIn(seen, from.width, Math.min(1, Math.max(0, share))))
    for (let column = 0; column < wide; column++) {
      colour.fill(0)
      if (fade < 1)
        for (const { side, off, share: part } of ways[column]!) {
          const { start, along, y } = lines[side]!
          readInto(colour, views[side]!.from, start + along * off, y, part)
        }
      const at = (row * wide + column) * 4
      for (let part = 0; part < 3; part++) paints[at + part] = colour[part]! * (1 - fade) + cover[part]! * fade
      paints[at + 3] = 255
    }
  }
  return paints
}

export function wrapped(quarters: Quarters, pictures: readonly Pixels[], soft: Pixels, square: number) {
  const paints = paintsAround(quarters, pictures, soft, square, { wide, high })
  const canvas = new OffscreenCanvas(wide, high)
  canvas.getContext("2d")!.putImageData(new ImageData(paints, wide, high), 0, 0)
  return canvas
}
