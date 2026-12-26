import { invertMatrix, multiplyMatrix } from "@airdesign/doom"
import { type Layer, lay, type Region, setMatrix, type Sheets } from "./brush.js"
import { average } from "./effects.js"
import { around, cornersIn, grown, joined, type Matrix, shared } from "./geometry.js"
import { type Moment, noticed, stepsFor } from "./mean.js"

export type Way = (beat: number) => Matrix

const apart = 1
const mostSteps = 256
const redrawn = 4
const alike = 1e-3
const straight = 1e-9
const wavers = 0.1

const determinant = ([a, b, c, d]: Matrix) => a * d - b * c

type Moved = { readonly whole: Matrix; readonly at: (share: number) => Matrix; readonly most: number }

export function movedBy(way: Way, { open, close, most }: Moment): Moved | null {
  const beatAt = (share: number) => (open + close) / 2 + (close - open) * share
  const [first, middle] = [way(open), way(beatAt(0))]
  if (Math.min(Math.abs(determinant(first)), Math.abs(determinant(middle))) < straight) return null
  const back = invertMatrix(middle)
  const known = new Map<number, Matrix>()
  const at = (share: number) => {
    const found = known.get(share) ?? multiplyMatrix(way(beatAt(share)), back)
    known.set(share, found)
    return found
  }
  return { whole: multiplyMatrix(way(close), invertMatrix(first)), at, most }
}

const keepsShape = ([a, b, c, d]: Matrix) =>
  Math.hypot(a, b) > straight && Math.abs(a - d) < alike && Math.abs(b + c) < alike

function shareOf([a, b, , , x, y]: Matrix, share: number): Matrix {
  const [long, turn] = [Math.hypot(a, b) ** share, Math.atan2(b, a) * share]
  const [c, s] = [long * Math.cos(turn), long * Math.sin(turn)]
  const [wide, high] = [a - 1, b]
  const whole = wide * wide + high * high
  if (whole < straight) return [c, s, -s, c, x * share, y * share]
  const [p, q] = [((c - 1) * wide + s * high) / whole, (s * wide - (c - 1) * high) / whole]
  return [c, s, -s, c, p * x - q * y, p * y + q * x]
}

const looks = [-0.5, -0.25, 0, 0.25, 0.5] as const

function gapOf(one: Matrix, other: Matrix, region: Region): number {
  const ends = cornersIn(other, region)
  return Math.max(...cornersIn(one, region).map(({ x, y }, at) => Math.hypot(x - ends[at]!.x, y - ends[at]!.y)))
}

const travelOf = ({ at }: Moved, region: Region) =>
  Math.max(...looks.map((share) => gapOf(at(share), at(looks[0]), region)))

const windingOf = ({ at }: Moved, region: Region) =>
  looks.slice(1).reduce<number>((sum, share, before) => sum + gapOf(at(share), at(looks[before]!), region), 0)

const steady = ({ whole, at }: Moved, region: Region, travel: number) =>
  keepsShape(whole) &&
  looks.every((share) => gapOf(at(share), shareOf(whole, share), region) <= Math.max(0.75, travel * wavers))

const sameAs = (one: Matrix, other: Matrix) => one.every((part, at) => Math.abs(part - other[at]!) < 1e-6)

export function smearer(pool: Sheets) {
  return function smear(onto: Layer, reach: Region, moved: Moved, draw: (into: Layer, before: Matrix) => void): number {
    const direct = travelOf(moved, reach)
    const even = steady(moved, reach, direct)
    const travel = even ? direct : windingOf(moved, reach)
    const place = even ? (share: number) => shareOf(moved.whole, share) : moved.at
    const under = (share: number, area: Region) => around(cornersIn(place(share), area))
    const doublings = even
      ? Math.ceil(Math.log2(Math.min(mostSteps, Math.max(2, travel / apart))))
      : Math.log2(stepsFor(Math.max(noticed, travel), moved.most))
    const steps = 2 ** doublings
    const redraws = !even || steps <= redrawn
    const seen = redraws ? onto.region : joined(onto.region, around(cornersIn(shareOf(moved.whole, -1), onto.region)))
    const region = shared(grown(looks.map((share) => under(share, reach)).reduce(joined), 2), grown(seen, 4))
    if (region.w <= 0 || region.h <= 0) return 1
    const copyAt = (before: Matrix): Layer => {
      const copy = pool.take(region)
      draw(copy, before)
      return copy
    }
    const averaged = (places: readonly Matrix[]): Layer => {
      if (places.every((each) => sameAs(each, places[0]!))) return copyAt(places[0]!)
      const half = places.length / 2
      const [early, late] = [averaged(places.slice(0, half)), averaged(places.slice(half))]
      average(early, late, 0.5)
      pool.give(late)
      return early
    }
    const smearedOut = (): Layer => {
      const total = copyAt(place((1 - steps) / (2 * steps)))
      for (let at = 0; at < doublings; at++) {
        const later = pool.take(region)
        setMatrix(later.brush, shareOf(moved.whole, 2 ** at / steps), region)
        later.brush.drawImage(total.sheet, 0, 0, region.w, region.h, region.x, region.y, region.w, region.h)
        average(total, later, 0.5)
        pool.give(later)
      }
      return total
    }
    const total = redraws
      ? averaged(Array.from({ length: steps }, (_, at) => place((at + 0.5) / steps - 0.5)))
      : smearedOut()
    lay(onto, total, onto.brush.globalAlpha)
    pool.give(total)
    return steps
  }
}

export const travels = (moved: Moved, region: Region): boolean => travelOf(moved, region) >= noticed
