export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value))
export const mix = (from: number, to: number, t: number): number => from + (to - from) * t
export const fract = (value: number): number => value - Math.floor(value)
export const radians = Math.PI / 180
export const circle = Math.PI * 2

export const span = (value: number, from: number, to: number): number => clamp((value - from) / (to - from))

export function smooth(value: number): number {
  const t = clamp(value)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export function outBack(value: number, over = 1.3): number {
  const t = clamp(value) - 1
  return 1 + t * t * ((over + 1) * t + over)
}

export const outQuint = (value: number): number => 1 - (1 - clamp(value)) ** 5

export const dice = (index: number, salt: number): number => fract(Math.sin(index * 127.1 + salt * 311.7) * 43758.5453)
