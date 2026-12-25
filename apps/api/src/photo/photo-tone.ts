import { clamp, hueOf, labOf, linear, linearOf, luminance, shownColor, smooth, type Triple } from "./photo-color.js"
import type { Tint } from "./photo-stats.js"

export type Knots = { readonly from: readonly number[]; readonly to: readonly number[] }

export type Grade = {
  readonly cast: Tint
  readonly black: number
  readonly white: number
  readonly gamma: number
  readonly contrast: number
  readonly pivot: number
  readonly saturation: number
  readonly vibrance: number
  readonly chroma: number
  readonly curve?: Knots
  readonly share?: number
}

export const untouched: Grade = {
  cast: [0, 0],
  black: 0,
  white: 1,
  gamma: 1,
  contrast: 0,
  pivot: 0.5,
  saturation: 1,
  vibrance: 0,
  chroma: 1,
}

const knee = 0.9
const foot = 0.08

export function toned(
  { black, white, gamma, contrast, pivot }: Pick<Grade, "black" | "white" | "gamma" | "contrast" | "pivot">,
  x: number,
): number {
  const room = white - black
  const top = (1 - black) / room
  const bottom = -black / room
  let t = (x - black) / room
  if (top > 1 && t > knee) {
    const u = clamp((t - knee) / (top - knee), 0, 1)
    t = knee + (1 - knee) * (1 - (1 - u) ** ((top - knee) / (1 - knee)))
  }
  if (bottom < 0 && t < foot) {
    const u = clamp((foot - t) / (foot - bottom), 0, 1)
    t = foot - foot * (1 - (1 - u) ** ((foot - bottom) / foot))
  }
  const y = clamp(t, 0, 1) ** gamma
  return y + contrast * 4 * y * (1 - y) * (y - pivot)
}

function throughKnots({ from, to }: Knots): (x: number) => number {
  const spans = from.length - 1
  const wide = Array.from({ length: spans }, (_, at) => from[at + 1]! - from[at]!)
  const rise = wide.map((w, at) => (to[at + 1]! - to[at]!) / w)
  const slopes = from.map((_, at) => {
    if (at === 0) return rise[0]!
    if (at === spans) return rise[spans - 1]!
    const [a, b] = [rise[at - 1]!, rise[at]!]
    if (a * b <= 0) return 0
    const [before, after] = [wide[at - 1]!, wide[at]!]
    return (3 * (before + after)) / ((2 * after + before) / a + (after + 2 * before) / b)
  })
  return (raw) => {
    const x = clamp(raw, from[0]!, from[spans]!)
    let at = 0
    while (at < spans - 1 && x >= from[at + 1]!) at += 1
    const t = (x - from[at]!) / wide[at]!
    return (
      to[at]! * (1 + 2 * t) * (1 - t) ** 2 +
      wide[at]! * slopes[at]! * t * (1 - t) ** 2 +
      to[at + 1]! * t * t * (3 - 2 * t) +
      wide[at]! * slopes[at + 1]! * t * t * (t - 1)
    )
  }
}

function grading(grade: Grade): (rgb: Triple) => Triple {
  const [castA, castB] = grade.cast
  const balanced = Math.max(Math.abs(castA), Math.abs(castB)) > 1e-5
  const white = linearOf(0.8, castA, castB)
  const level = luminance(...white)
  const gains = white.map((value) => level / value)
  const curve = grade.curve === undefined ? undefined : throughKnots(grade.curve)
  return (rgb) => {
    const fade = 1 - smooth(0.94, 1, Math.min(...rgb))
    const [r, g, b] = rgb.map((value, channel) =>
      balanced ? linear(value) * (1 + (gains[channel]! - 1) * fade) : linear(value),
    ) as Triple
    const [l, x, y] = labOf(r, g, b)
    const c = Math.hypot(x, y)
    const hue = hueOf(x, y)
    let lit = toned(grade, l)
    if (curve !== undefined) lit = curve(lit)
    if (lit > l) lit = l + (lit - l) * (1 - smooth(0.08, 0.16, c) * smooth(0.65, 0.85, l))
    const follow = clamp(lit / Math.max(l, 0.02), 0.6, 1.35) ** 0.8
    const skin = smooth(15, 30, hue) * (1 - smooth(75, 95, hue)) * smooth(0.02, 0.05, c)
    const strong = grade.saturation * (1 + grade.vibrance * (1 - smooth(0.05, 0.17, c)))
    const strength = follow * (1 + (strong - 1) * (1 - 0.65 * skin)) * grade.chroma
    const shown = shownColor(lit, x * strength, y * strength)
    if (grade.share === undefined) return shown
    const { share } = grade
    return shown.map((value, channel) => clamp(rgb[channel]! + (value - rgb[channel]!) * share, 0, 1)) as Triple
  }
}

export const tablePoints = 33

export function tableOf(steps: readonly Grade[], points = tablePoints): Float32Array {
  const grades = steps.map(grading)
  const table = new Float32Array(points ** 3 * 3)
  let at = 0
  for (let r = 0; r < points; r += 1)
    for (let g = 0; g < points; g += 1)
      for (let b = 0; b < points; b += 1) {
        let rgb: Triple = [r / (points - 1), g / (points - 1), b / (points - 1)]
        for (const grade of grades) rgb = grade(rgb)
        table.set(rgb, at)
        at += 3
      }
  return table
}

export const labOfBytes = (r: number, g: number, b: number): Triple =>
  labOf(linear(r / 255), linear(g / 255), linear(b / 255))
