import { type Camera, dot, unit, type Vector } from "./camera.ts"
import type { Grid } from "./grid.ts"
import { degrees } from "./spots.ts"

export type Light = {
  readonly sun: Vector
  readonly sure: number
  readonly hard: number
  readonly tint: Vector
  readonly around: readonly Vector[]
}

export const cellsOf = ({ wide, high }: Grid): Grid => (wide >= high ? { wide: 14, high: 10 } : { wide: 10, high: 14 })

const bins = 162
const golden = (1 + Math.sqrt(5)) / 2
const suns: readonly Vector[] = Array.from({ length: bins }, (_, at) => {
  const y = (at + 0.5) / bins
  const turn = (2 * Math.PI * at) / golden
  const flat = Math.sqrt(1 - y * y)
  return [flat * Math.cos(turn), y, flat * Math.sin(turn)]
})
const mirrored = ([x, y, z]: Vector): Vector => [-x, y, z]
const ways = 6
const mirroredWay = [1, 0, 2, 3, 4, 5]
const beside = 0.9
const near = 0.85
const sameSun = 60

export function raysOf(size: Grid, { tilt, roll, focal }: Camera, flipped: boolean): Float32Array {
  const cells = cellsOf(size)
  const [cosRoll, sinRoll] = [Math.cos(roll), Math.sin(roll) * (flipped ? -1 : 1)]
  const [cosTilt, sinTilt] = [Math.cos(tilt), -Math.sin(tilt)]
  const rays = new Float32Array(cells.wide * cells.high * 5)
  for (let row = 0; row < cells.high; row += 1)
    for (let column = 0; column < cells.wide; column += 1) {
      const across = ((column + 0.5) / cells.wide - 0.5) * size.wide
      const down = ((row + 0.5) / cells.high - 0.5) * size.high
      const [x, y] = [across / focal, -down / focal]
      const [turnedX, turnedY] = [cosRoll * x - sinRoll * y, sinRoll * x + cosRoll * y]
      const ray = unit([turnedX, cosTilt * turnedY + sinTilt, sinTilt * turnedY - cosTilt])
      rays.set([...ray, (across / size.wide) * 2, (down / size.high) * 2], (row * cells.wide + column) * 5)
    }
  return rays
}

function chances(scores: readonly number[]): readonly number[] {
  const most = Math.max(...scores)
  const raw = scores.map((score) => Math.exp(score - most))
  const all = raw.reduce((sum, one) => sum + one, 0)
  return raw.map((one) => one / all)
}

function mirroredBack(chance: readonly number[]): readonly number[] {
  const spread = suns.map((sun) =>
    suns.reduce((sum, other, at) => sum + Math.exp(sameSun * (dot(sun, mirrored(other)) - 1)) * chance[at]!, 0),
  )
  const all = spread.reduce((sum, one) => sum + one, 0)
  return spread.map((one) => one / all)
}

export function lightOf(plain: Float32Array, flipped: Float32Array): Light {
  const own = chances([...plain.subarray(0, bins)])
  const other = mirroredBack(chances([...flipped.subarray(0, bins)]))
  const chance = own.map((one, at) => (one + other[at]!) / 2)
  const around = (sun: Vector, reach: number) => suns.map((each, at) => (dot(each, sun) > reach ? chance[at]! : 0))
  const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0)
  const crowds = suns.map((sun) => total(around(sun, beside)))
  const best = suns[crowds.indexOf(Math.max(...crowds))]!
  const held = around(best, near)
  const along = (axis: 0 | 1 | 2) => suns.reduce((sum, sun, at) => sum + sun[axis] * held[at]!, 0)
  const colour = (at: number, otherAt = at): Vector => {
    const channel = (part: number) => Math.exp((plain[bins + at + part]! + flipped[bins + otherAt + part]!) / 2)
    return [channel(0), channel(1), channel(2)]
  }
  return {
    sun: unit([along(0), along(1), along(2)]),
    sure: total(held),
    hard: Math.exp((plain[bins]! + flipped[bins]!) / 2),
    tint: colour(1),
    around: Array.from({ length: ways }, (_, way) => colour(4 + way * 3, 4 + mirroredWay[way]! * 3)),
  }
}

export const sunAt = ([turn, high]: readonly [number, number]): Vector => {
  const flat = Math.cos(high / degrees)
  return [Math.sin(turn / degrees) * flat, Math.sin(high / degrees), -Math.cos(turn / degrees) * flat]
}

export const compass = ([x, y, z]: Vector): readonly [number, number] => [
  Math.atan2(x, -z) * degrees,
  Math.asin(y) * degrees,
]
