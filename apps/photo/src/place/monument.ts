import type { Vector } from "./camera.ts"
import type { Space } from "./space.ts"
import { bump, degrees, type Floor, type Spot, type Thing } from "./spots.ts"
import type { Look } from "./view.ts"

export type Monument = {
  readonly spot: Spot
  readonly view: Look
  readonly tall: number
  readonly fills: number
  readonly wide: number
}

type Frame = Look & { readonly top: number; readonly bottom: number }

const frames = [-1, -0.5, 0, 0.5, 1]
const inFrame = 0.97
const fillings = [0.78, 0.66, 0.54, 0.42]
const lowest = 2.5
const usualTall = 9

export function wholeFrame({ wide, high, focal, right, up, ahead }: Space, ratio: number, raised: number): Frame {
  const crop = Math.min(1, (high * ratio) / wide) * inFrame
  const half = (wide * crop) / ratio / 2
  const lift = (high / 2 - half) * raised
  const y = lift / focal
  const look: Vector = [(right[1] * y - right[2]) * 10, (up[1] * y - up[2]) * 10, -(ahead[1] * y - ahead[2]) * 10]
  const middle = 0.5 - lift / high
  return {
    eye: [0, 0, 0],
    look,
    mm: (36 * focal) / wide / crop,
    top: middle - half / high,
    bottom: middle + half / high,
  }
}

function groundUnder({ wide, high, far }: Pick<Space, "wide" | "high" | "far">, mask: Uint8Array): Float32Array {
  const under = new Float32Array(far.length)
  for (let column = 0; column < wide; column += 1) {
    let ground = 0
    for (let row = high - 1; row >= 0; row -= 1) {
      const own = row * wide + column
      if (mask[own] === 1) ground = far[own]!
      under[own] = ground
    }
  }
  return under
}

const inFront = (own: number, under: number, far: number) => own < far * 0.8 && !(own > far * 0.4 && under > far * 0.92)

type Search = {
  readonly space: Space
  readonly mask: Uint8Array
  readonly under: Float32Array
  readonly sky: Float32Array
  readonly thing: Thing
}
type Footed = {
  readonly column: number
  readonly row: number
  readonly far: number
  readonly share: number
  readonly rise: number
  readonly deep: number
}

const sides = Array.from({ length: 17 }, (_, at) => (at - 8) / 16)

function standingAt({ space, mask, under, sky }: Search, { column, row, far, share, rise, deep }: Footed) {
  const { wide, high } = space
  const at = (x: number, y: number) => {
    const [c, r] = [Math.round(column + x * share * wide), Math.round(row + y)]
    return c < 0 || c >= wide || r < 0 || r >= high ? undefined : r * wide + c
  }
  let [footed, looked, over, behind, clear, upper, beside] = [0, 0, 0, 0, 0, 0, 0]
  for (const side of sides) {
    for (const back of [0, 0.5, 1]) {
      const own = at(side, -back * deep)
      if (own === undefined) continue
      looked += 1
      if (mask[own] === 1) footed += 1
    }
    for (let part = 1; part <= 20; part += 1) {
      const own = at(side, (-part / 20) * rise)
      if (own === undefined) continue
      const free = mask[own] !== 1
      if ((part === 2 || part === 3) && free && under[own]! > 0 && under[own]! < far * 1.25) return undefined
      behind += 1
      if (inFront(space.far[own]!, under[own]!, far)) over += 1
      else if (part > 2 && free && space.far[own]! < far * 1.08) beside += 1
      if (part <= 8) continue
      upper += 1
      if (sky[own]! > 0.5) clear += 1
    }
  }
  if (footed / looked < 0.72 || over / behind > 0.025 || beside / behind > 0.03) return undefined
  const before = sides.flatMap((side) => [1, 2, 3].flatMap((part) => at(side * 1.1, part * 0.02 * high) ?? []))
  const open = before.filter((own) => mask[own] === 1 && space.far[own]! > far * 0.6)
  if (open.length < before.length * 0.94) return undefined
  return { footed: footed / looked, over: over / behind, clear: clear / Math.max(1, upper) }
}

export function monumentOf(space: Space, floor: Floor, thing: Thing, sky: Float32Array, ratio: number) {
  const { wide, high, at, far, focal } = space
  const search: Search = { space, mask: floor.mask, under: groundUnder(space, floor.mask), sky, thing }
  let best: (Monument & { readonly score: number }) | undefined
  for (const frame of frames.map((raised) => wholeFrame(space, ratio, raised))) {
    const tallFrame = frame.bottom - frame.top
    const last = Math.min(high - 2, frame.bottom * high)
    for (let row = Math.floor(frame.top * high); row < last; row += 4)
      for (let column = 8; column < wide - 8; column += 6) {
        const own = row * wide + column
        const flat = Math.hypot(at[own * 3]!, at[own * 3 + 2]!)
        const [across, down] = [(column + 0.5) / wide, (row + 0.5) / high]
        const foot = (down - frame.top) / tallFrame
        if (floor.mask[own] !== 1 || flat < 4 || flat > 60 || foot < 0.5 || foot > 0.93) continue
        for (const fills of fillings) {
          const rise = fills * tallFrame * high
          const tall = (rise * flat) / focal
          const size = tall / thing.tall
          const share = ((thing.wide * size) / flat) * (focal / wide)
          if (foot - fills < 0.045 || across - share / 2 < 0.03 || across + share / 2 > 0.97) continue
          if (share > 0.52 || tall < lowest) continue
          const deep = ((Math.min(thing.deep, thing.wide) * size) / flat) * (1.5 / flat) * focal
          const stands = standingAt(search, { column, row, far: far[own]!, share, rise, deep })
          if (stands === undefined) continue
          const score =
            (0.3 + bump(Math.abs(across - 0.5) - 0.1, 0.2)) *
            stands.footed *
            (0.55 + stands.clear) *
            bump(fills - 0.7, 0.28) *
            bump(Math.log(tall / usualTall), 1.1) *
            (1 + Math.min(0.1, stands.over) * 3) *
            bump(foot - 0.82, 0.2) *
            (1 - share * 0.6)
          if (best !== undefined && score <= best.score) continue
          const place: Vector = [at[own * 3]!, at[own * 3 + 1]!, at[own * 3 + 2]!]
          const steep = Math.atan2(-place[1], flat) * degrees
          const spot = { across, down, at: place, far: far[own]!, steep, lit: 1, score }
          const { eye, look, mm } = frame
          best = { score, tall, fills, wide: share, spot, view: { eye, look, mm } }
        }
      }
  }
  return best
}

export function settled({ far, wide, high, focal }: Space, { mask }: Floor, { spot, tall, wide: share }: Monument) {
  const under = groundUnder({ far, wide, high }, mask)
  const flat = Math.hypot(spot.at[0], spot.at[2])
  const outlined = (each: number) => {
    const across = ((each % wide) + 0.5) / wide
    const up = ((spot.down - (Math.floor(each / wide) + 0.5) / high) * high * flat) / focal / tall
    return up > 0.03 && up < 1.1 && Math.abs(across - spot.across) < share * 0.6
  }
  return far.map((own, each) => {
    if (own > spot.far * 0.4 && own < spot.far * 0.8 && under[each]! > spot.far * 0.92)
      return Math.max(spot.far * 1.32, under[each]!)
    return own >= spot.far * 0.8 && own < spot.far * 1.08 && outlined(each) ? spot.far * 1.08 : own
  })
}
