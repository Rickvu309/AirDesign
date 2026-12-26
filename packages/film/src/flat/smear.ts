import { identityMatrix, invertMatrix, multiplyMatrix } from "@airdesign/doom"
import { type Layer, lay, type Region, setMatrix, type Sheets } from "./brush.js"
import { average } from "./effects.js"
import { around, cornersIn, grown, joined, type Matrix, shared } from "./geometry.js"
import { type Moment, noticed } from "./mean.js"

export type Way = (beat: number) => Matrix

const apart = 1
const mostSteps = 256
const redraws = 4
const loosely = 1.5
const finest = 6
const least = 0.25
const alike = 1e-3
const straight = 1e-9
const wavers = 0.025

const determinant = ([a, b, c, d]: Matrix) => a * d - b * c

type Moved = (share: number) => Matrix

export function movedBy(way: Way, { open, close }: Moment): Moved | null {
  const beatAt = (share: number) => (open + close) / 2 + (close - open) * share
  const [first, middle] = [way(open), way(beatAt(0))]
  if (Math.min(Math.abs(determinant(first)), Math.abs(determinant(middle))) < straight) return null
  const back = invertMatrix(middle)
  const known = new Map<number, Matrix>()
  return (share) => {
    const found = known.get(share) ?? multiplyMatrix(way(beatAt(share)), back)
    known.set(share, found)
    return found
  }
}

const keepsShape = ([a, b, c, d]: Matrix) =>
  Math.hypot(a, b) > straight && Math.abs(a - d) < alike && Math.abs(b + c) < alike

export function squeezes(way: Way, { open, close }: Moment): boolean {
  const [first, middle, last] = [open, (open + close) / 2, close].map(way) as [Matrix, Matrix, Matrix]
  const steady = (other: Matrix) =>
    Math.abs(determinant(other)) > straight && keepsShape(multiplyMatrix(other, invertMatrix(first)))
  return Math.abs(determinant(first)) <= straight || !steady(middle) || !steady(last)
}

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

const travelOf = (at: Moved, region: Region) =>
  Math.max(...looks.map((share) => gapOf(at(share), at(looks[0]), region)))

type Leg = { readonly middle: Matrix; readonly along: Matrix; readonly steps: number }
type Legs = Leg | readonly [Legs, Legs]

function legsOf(at: Moved, reach: Region): Legs {
  const go = (from: number, long: number, deep: number): Legs => {
    const middle = at(from + long / 2)
    const placeAt = (share: number) => at(from + long * (0.5 + share))
    const travel = Math.max(...looks.map((share) => gapOf(placeAt(share), placeAt(looks[0]), reach)))
    if (travel <= (deep === 0 ? noticed : apart)) return { middle, along: identityMatrix, steps: 1 }
    const start = placeAt(looks[0])
    const along = Math.abs(determinant(start)) < straight ? null : multiplyMatrix(placeAt(0.5), invertMatrix(start))
    const slack = Math.max(least, travel * wavers)
    const squeezed = along !== null && !keepsShape(along)
    const even =
      along !== null &&
      !squeezed &&
      looks.every((share) => gapOf(placeAt(share), multiplyMatrix(shareOf(along, share), middle), reach) <= slack)
    if (even)
      return { middle, along, steps: 2 ** Math.ceil(Math.log2(Math.min(mostSteps, Math.max(2, travel / apart)))) }
    if (deep >= finest || (squeezed && travel <= loosely)) return { middle, along: identityMatrix, steps: 1 }
    return [go(from, long / 2, deep + 1), go(from + long / 2, long / 2, deep + 1)]
  }
  return go(-0.5, 1, 0)
}

const each = (legs: Legs): readonly Leg[] => ("steps" in legs ? [legs] : [...each(legs[0]), ...each(legs[1])])

export function smearer(pool: Sheets) {
  return function smear(onto: Layer, reach: Region, moved: Moved, draw: (into: Layer, before: Matrix) => void): number {
    const legs = legsOf(moved, reach)
    const all = each(legs)
    const shifted = all.map(({ along }) => around(cornersIn(shareOf(along, -1), onto.region)))
    const filled = all.flatMap(({ middle, along }) =>
      looks.map((share) => around(cornersIn(multiplyMatrix(shareOf(along, share), middle), reach))),
    )
    const region = shared(grown(filled.reduce(joined), 2), grown(shifted.reduce(joined, onto.region), 4))
    if (region.w <= 0 || region.h <= 0) return 1
    const copyAt = (before: Matrix): Layer => {
      const copy = pool.take(region)
      draw(copy, before)
      return copy
    }
    const halved = (early: Layer, late: Layer): Layer => {
      average(early, late, 0.5)
      pool.give(late)
      return early
    }
    const alongLeg = ({ middle, along, steps }: Leg): Layer => {
      const placed = (at: number) => copyAt(multiplyMatrix(shareOf(along, (at + 0.5) / steps - 0.5), middle))
      const redrawn = (from: number, count: number): Layer =>
        count === 1 ? placed(from) : halved(redrawn(from, count / 2), redrawn(from + count / 2, count / 2))
      if (steps <= redraws) return redrawn(0, steps)
      let total = placed(0)
      for (let far = 1; far < steps; far *= 2) {
        const later = pool.take(region)
        setMatrix(later.brush, shareOf(along, far / steps), region)
        later.brush.drawImage(total.sheet, 0, 0, region.w, region.h, region.x, region.y, region.w, region.h)
        total = halved(total, later)
      }
      return total
    }
    const averaged = (part: Legs): Layer =>
      "steps" in part ? alongLeg(part) : halved(averaged(part[0]), averaged(part[1]))
    const total = averaged(legs)
    lay(onto, total, onto.brush.globalAlpha)
    pool.give(total)
    return all.reduce((sum, { steps }) => sum + steps, 0)
  }
}

export const travels = (moved: Moved, region: Region): boolean => travelOf(moved, region) >= noticed
