export type Triple = [number, number, number]

const toLms = [
  0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566, 0.0883024619, 0.2817188376,
  0.6299787005,
] as const
const toLab = [
  0.2104542553, 0.793617785, -0.0040720468, 1.9779984951, -2.428592205, 0.4505937099, 0.0259040371, 0.7827717662,
  -0.808675766,
] as const

type Matrix = readonly number[]

function inverse(m: Matrix): Matrix {
  const [a, b, c, d, e, f, g, h, i] = m as readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ]
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  return [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ].map((value) => value / det)
}

const fromLms = inverse(toLms)
const fromLab = inverse(toLab)

const times = (m: Matrix, x: number, y: number, z: number): Triple => [
  m[0]! * x + m[1]! * y + m[2]! * z,
  m[3]! * x + m[4]! * y + m[5]! * z,
  m[6]! * x + m[7]! * y + m[8]! * z,
]

export const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value)

export function smooth(from: number, to: number, x: number): number {
  const t = clamp((x - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

export const linear = (s: number) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)

export function encoded(value: number): number {
  const l = clamp(value, 0, 1)
  return l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055
}

export const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

export function labOf(r: number, g: number, b: number): Triple {
  const [l, m, s] = times(toLms, r, g, b)
  return times(toLab, Math.cbrt(l), Math.cbrt(m), Math.cbrt(s))
}

export function linearOf(l: number, a: number, b: number): Triple {
  const [x, y, z] = times(fromLab, l, a, b)
  return times(fromLms, x ** 3, y ** 3, z ** 3)
}

const slack = 1e-4
const shown = (rgb: Triple) => rgb.every((value) => value >= -slack && value <= 1 + slack)

export function shownColor(lightness: number, a: number, b: number): Triple {
  const l = clamp(lightness, 0, 1)
  let rgb = linearOf(l, a, b)
  if (!shown(rgb)) {
    let low = 0
    let high = 1
    for (let halving = 0; halving < 12; halving += 1) {
      const middle = (low + high) / 2
      if (shown(linearOf(l, a * middle, b * middle))) low = middle
      else high = middle
    }
    rgb = linearOf(l, a * low, b * low)
  }
  return [encoded(rgb[0]), encoded(rgb[1]), encoded(rgb[2])]
}

export const hueOf = (a: number, b: number) => (Math.atan2(b, a) * 180) / Math.PI
