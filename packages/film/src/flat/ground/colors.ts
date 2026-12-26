import type { Hex } from "@airdesign/doom"
import { clamp, mix } from "../../pose/numbers.js"

type Seen = readonly [number, number, number]

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
const shown = (value: number) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055)

const seen = (color: Hex): Seen => {
  const [r, g, b] = [1, 3, 5].map((at) => linear(Number.parseInt(color.slice(at, at + 2), 16) / 255)) as [
    number,
    number,
    number,
  ]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

const levels = ([light, a, b]: Seen): Seen => {
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    255 * shown(clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    255 * shown(clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    255 * shown(clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ]
}

export const steps = 256

export function ramp(colors: readonly Hex[]): Uint8ClampedArray {
  const stops = colors.map(seen)
  const made = new Uint8ClampedArray(steps * 3)
  for (let step = 0; step < steps; step += 1) {
    const place = (step / (steps - 1)) * (stops.length - 1)
    const from = Math.min(Math.floor(place), Math.max(0, stops.length - 2))
    const [one, two] = [stops[from]!, stops[Math.min(from + 1, stops.length - 1)]!]
    made.set(
      levels([0, 1, 2].map((part) => mix(one[part]!, two[part]!, place - from)) as [number, number, number]),
      step * 3,
    )
  }
  return made
}
