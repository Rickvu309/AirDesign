import type { Light } from "./light.ts"
import type { Space } from "./space.ts"
import type { Floor } from "./spots.ts"

export type Shade = {
  readonly lit: Float32Array
  readonly dark: number
  readonly tone: readonly [number, number]
  readonly found: boolean
  readonly cool: number
  readonly white: number
  readonly hard: number
}

const floorAt = 0.004
const enough = 200
const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
const share = (values: readonly number[], at: number) => values[Math.floor(values.length * at)]!
export const linear = (value: number): number => ((value / 255 + 0.055) / 1.055) ** 2.4

function softened(light: Float32Array, wide: number, high: number): Float32Array {
  const reach = Math.max(2, Math.round(wide / 96))
  const blurred = (from: Float32Array, across: boolean) =>
    from.map((_, own) => {
      const [column, row] = [own % wide, Math.floor(own / wide)]
      let sum = 0
      for (let step = -reach; step <= reach; step += 1)
        sum += across
          ? from[row * wide + between(column + step, 0, wide - 1)]!
          : from[between(row + step, 0, high - 1) * wide + column]!
      return sum / (reach * 2 + 1)
    })
  return blurred(blurred(blurred(blurred(light, true), false), true), false)
}

function parted(sorted: readonly number[]) {
  const sums = [0]
  const squares = [0]
  for (const [at, value] of sorted.entries()) {
    sums.push(sums[at]! + value)
    squares.push(squares[at]! + value * value)
  }
  const count = sorted.length
  const whole = sums[count]!
  const spread = squares[count]! / count - (whole / count) ** 2
  let best = { apart: 0, low: whole / count, high: whole / count }
  for (let at = Math.floor(count * 0.06); at < count * 0.94; at += 1) {
    const low = sums[at]! / at
    const high = (whole - sums[at]!) / (count - at)
    const apart = ((at * (count - at)) / count / count) * (high - low) ** 2
    if (apart > best.apart) best = { apart, low, high }
  }
  return { low: best.low, high: best.high, split: best.apart / Math.max(1e-6, spread) }
}

type Ground = { readonly own: readonly number[]; readonly logs: Float32Array; readonly colour: Float32Array }

function colourGap({ own, logs, colour }: Ground, isLow: (log: number) => boolean, isHigh: (log: number) => boolean) {
  const sums = [0, 0, 0, 0, 0, 0]
  for (const at of own) {
    const side = isLow(logs[at]!) ? 0 : isHigh(logs[at]!) ? 3 : undefined
    if (side === undefined) continue
    for (let channel = 0; channel < 3; channel += 1) sums[side + channel]! += colour[at * 3 + channel]!
  }
  const [lowRed, lowGreen, lowBlue, red, green, blue] = sums as [number, number, number, number, number, number]
  return {
    red: Math.log(((lowRed / lowGreen) * green) / red),
    blue: Math.log(((lowBlue / lowGreen) * green) / blue),
    grey: Math.abs(Math.log(red / green)) < 0.2 && Math.abs(Math.log(blue / green)) < 0.3,
  }
}

function shadowsIn(ground: Ground, sorted: readonly number[], hard: number) {
  const { low, high, split } = parted(sorted)
  const middle = (low + high) / 2
  const near = (value: number) => sorted.filter((log) => Math.abs(log - value) < (high - low) * 0.12).length
  const dip = near(middle) / Math.min(near(low), near(high))
  const { red, blue, grey } = colourGap(
    ground,
    (log) => log <= middle,
    (log) => log > middle,
  )
  const same = red < 0.1 && red > -0.45 && blue > -0.12
  const bluer = grey && red < -0.08 && red > -0.5 && blue > 0.15 && blue < 0.7
  const clear = same && split > 0.8 && dip < 0.6 && blue > 0.25
  const harder = clear || (bluer && hard > 0.7 && split > 0.66) ? Math.max(3, hard) : hard
  const found = harder > 0.7 && high - low > 0.55 && ((split > 0.66 && same && dip < 0.6) || bluer)
  if (!found) return { hard: harder, shadow: undefined }
  const deepest = dip < 0.6 ? low : Math.min(low, share(sorted, 0.04))
  const { red: redder, blue: bluest } = colourGap(
    ground,
    (log) => log < deepest + (high - deepest) * 0.25,
    (log) => log > high,
  )
  const tone = [between(redder, -0.5, 0.1), between(bluest, 0, 0.6)] as const
  return { hard: harder, shadow: { deepest, high, tone } }
}

export function shadeOf({ wide, high, far }: Space, { mask }: Floor, rgb: Float32Array, { hard }: Light): Shade {
  const count = wide * high
  const colour = rgb.map(linear)
  const bright = new Float32Array(count).map(
    (_, at) => 0.2126 * colour[at * 3]! + 0.7152 * colour[at * 3 + 1]! + 0.0722 * colour[at * 3 + 2]!,
  )
  const near = mean([...bright].filter((_, at) => far[at]! < 60).map((value) => Math.min(1, value)))
  const soft = softened(bright, wide, high)
  const logs = soft.map((value) => Math.log(value + floorAt))
  const own = [...mask.keys()].filter((at) => mask[at] === 1)
  const sorted = own.map((at) => logs[at]!).sort((one, other) => one - other)
  const read = sorted.length > enough ? shadowsIn({ own, logs, colour }, sorted, hard) : { hard, shadow: undefined }
  const { shadow } = read
  const lower = own.filter((at) => at >= count * 0.55)
  const floor = lower.map((at) => soft[at]!).sort((one, other) => one - other)
  const half = own.filter((at) => at >= count * 0.5)
  const red = half.reduce((sum, at) => sum + colour[at * 3]!, 0)
  const blue = half.reduce((sum, at) => sum + colour[at * 3 + 2]!, 0)
  const sunny = shadow === undefined ? near : Math.exp(share(sorted, 0.8))
  const edge = shadow === undefined ? 0 : (shadow.deepest + shadow.high) / 2
  const gentle = shadow === undefined ? 1 : (shadow.high - shadow.deepest) * 0.11
  return {
    lit: logs.map((log) => (shadow === undefined ? 1 : 1 / (1 + Math.exp((edge - log) / gentle)))),
    dark:
      shadow === undefined
        ? between((1 / (1 + read.hard)) ** 0.75, 0.2, 1)
        : between(Math.exp(shadow.deepest - shadow.high), 0.12, 0.75),
    tone: shadow?.tone ?? (hard > 1.5 ? [-0.1, 0.14] : [0, 0]),
    found: shadow !== undefined,
    cool: read.hard < 1 && red > 0 ? between((blue / red) ** 0.6, 1, 1.5) : 1,
    white: between(Math.min(floor.length > 60 ? share(floor, 0.7) / 0.055 : 9, near / 0.2, sunny / 0.16), 0.3, 1.1),
    hard: read.hard,
  }
}
