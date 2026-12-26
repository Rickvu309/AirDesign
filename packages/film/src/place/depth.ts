import type { Plan } from "./plan.js"

export type Depths = {
  readonly wide: number
  readonly high: number
  readonly far: Float32Array
  readonly lit: Float32Array
}

type Pixels = { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }

const longest = 1600

export function depthsIn({ width, height, data }: Pixels, { near, far }: Pick<Plan, "near" | "far">): Depths {
  const reach = Math.log(far / near)
  const step = Math.ceil(Math.max(width, height) / longest)
  const [wide, high] = [Math.ceil(width / step), Math.ceil(height / step)]
  const count = wide * high
  const from = (at: number) => (Math.floor(at / wide) * width + (at % wide)) * step * 4
  const fine = data.some((value, at) => at % 4 === 1 && Math.abs(value - data[at - 1]!) > 2)
  const nearness = (at: number) => (fine ? (data[at]! * 256 + data[at + 1]!) / 65_535 : data[at]! / 255)
  return {
    wide,
    high,
    far: Float32Array.from({ length: count }, (_, at) => near * Math.exp((1 - nearness(from(at))) * reach)),
    lit: Float32Array.from({ length: count }, (_, at) => (fine ? data[from(at) + 2]! / 255 : 1)),
  }
}
