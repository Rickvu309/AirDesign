import { circle as turn, clamp } from "../pose/numbers.js"
import type { Circle, Picture } from "./edges.js"

type Colour = readonly [number, number, number]
export type Known = {
  readonly lit: readonly [right: number, up: number]
  readonly shine: number
  readonly mean: Colour
  readonly rim: Colour
  readonly busy: number
  readonly spokes: number
}

const cells = 48
const around = 240

const linear = (value: number) => {
  const part = value / 255
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
}

export function seenAs(colour: Colour): Colour {
  const [red, green, blue] = colour.map(linear) as [number, number, number]
  const long = Math.cbrt(0.4122 * red + 0.5363 * green + 0.0515 * blue)
  const middle = Math.cbrt(0.2119 * red + 0.6807 * green + 0.1074 * blue)
  const short = Math.cbrt(0.0883 * red + 0.2817 * green + 0.63 * blue)
  return [
    0.2105 * long + 0.7936 * middle - 0.0041 * short,
    1.978 * long - 2.4286 * middle + 0.4506 * short,
    0.026 * long + 0.7828 * middle - 0.8087 * short,
  ]
}

export const apart = (one: Colour, other: Colour): number =>
  Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2])

export const rich = ([, green, blue]: Colour): number => Math.hypot(green, blue)

const lightOf = ([red, green, blue]: Colour) => 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)

const spokeAngles = 120
const flicker = 0.1

function spokesIn(lightness: (across: number, down: number) => number, { x, y, r }: Circle): number {
  const lights = Array.from({ length: spokeAngles }, (_, step) => {
    const angle = (step / spokeAngles) * turn
    const bands = [0.5, 0.6, 0.7, 0.8, 0.9].map((out) => {
      return lightness(x + r * out * Math.cos(angle), y + r * out * Math.sin(angle))
    })
    return bands.reduce((sum, light) => sum + light, 0) / bands.length
  })
  let [most, spokes] = [flicker, 0]
  for (let count = 2; count < spokeAngles / 2; count++) {
    let [along, across] = [0, 0]
    for (const [step, light] of lights.entries()) {
      along += light * Math.cos((step / spokeAngles) * turn * count)
      across += light * Math.sin((step / spokeAngles) * turn * count)
    }
    const swing = (4 * Math.hypot(along, across)) / spokeAngles
    if (swing <= most) continue
    most = swing
    spokes = count
  }
  return spokes
}

export function knownOf({ data, width, height }: Picture, { x, y, r }: Circle): Known {
  const at = (across: number, down: number): Colour => {
    const column = clamp(Math.round(across * width), 0, width - 1)
    const row = clamp(Math.round(down * width), 0, height - 1)
    const from = (row * width + column) * 4
    return [data[from]!, data[from + 1]!, data[from + 2]!]
  }
  const mean = [0, 0, 0]
  const rim = [0, 0, 0]
  const brights: number[] = []
  let [count, rims, light, right, up, spread] = [0, 0, 0, 0, 0, 0]
  for (let row = 0; row < cells; row++)
    for (let column = 0; column < cells; column++) {
      const [u, v] = [((column + 0.5) / cells) * 2 - 1, ((row + 0.5) / cells) * 2 - 1]
      const out = Math.hypot(u, v)
      if (out > 0.95) continue
      const colour = at(x + u * r, y + v * r)
      const lightness = lightOf(colour)
      count++
      light += lightness
      right += lightness * u
      up -= lightness * v
      spread += u * u
      brights.push(Math.max(...colour))
      colour.forEach((part, index) => (mean[index]! += part))
      if (out <= 0.8) continue
      rims++
      colour.forEach((part, index) => (rim[index]! += part))
    }
  const slope = (lean: number) => clamp(lean / spread / (light / count + 0.02), -0.6, 0.6)
  const bright = brights.sort((one, other) => one - other)[Math.floor(count * 0.9)]!
  let [sum, squares, places] = [0, 0, 0]
  for (let index = 0; index < around; index++) {
    const out = r * (1.15 + (index / around) * 1.2)
    const [across, down] = [x + out * Math.cos(index * 2.39996), y + out * Math.sin(index * 2.39996)]
    if (across < 0 || down < 0 || across > 1 || down > height / width) continue
    const [red, green, blue] = at(across, down)
    const lightness = 0.3 * red + 0.59 * green + 0.11 * blue
    sum += lightness
    squares += lightness * lightness
    places++
  }
  const averaged = (total: readonly number[], many: number) => seenAs(total.map((part) => part / many) as never)
  const shine = clamp(0.8 / (linear(bright) + 0.02), 1, 1.9)
  return {
    lit: [slope(right), slope(up)],
    shine,
    spokes: spokesIn((across, down) => Math.min(1, lightOf(at(across, down)) * shine), { x, y, r }),
    mean: averaged(mean, count),
    rim: averaged(rim, rims),
    busy: places === 0 ? 0 : Math.sqrt(Math.max(0, squares / places - (sum / places) ** 2)),
  }
}
