export type Point = { readonly x: number; readonly y: number }

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const lerp = (from: number, to: number, part: number) => from + (to - from) * part
export const during = (time: number, from: number, to: number) => clamp((time - from) / (to - from))
export const easeOut = (part: number) => 1 - (1 - part) ** 4
export const easeInOut = (part: number) => (part < 0.5 ? 2 * part * part : 1 - (2 - 2 * part) ** 2 / 2)
export const hump = (part: number) => Math.sin(part * Math.PI)

export function spring(time: number, damping: number, speed: number) {
  if (time <= 0) return 0
  return 1 - Math.exp(-damping * time) * (Math.cos(speed * time) + (damping / speed) * Math.sin(speed * time))
}

export const between = (from: Point, to: Point, part: number, lift = 0): Point => ({
  x: lerp(from.x, to.x, part),
  y: lerp(from.y, to.y, part) - lift,
})

export const arc = (from: Point, to: Point, part: number, height: number) =>
  between(from, to, part, height * 4 * part * (1 - part))

const channels = (ink: string) => [1, 3, 5].map((start) => Number.parseInt(ink.slice(start, start + 2), 16))

export function mixInk(from: string, to: string, part: number) {
  if (part <= 0) return from
  if (part >= 1) return to
  const target = channels(to)
  const mixed = channels(from).map((channel, index) => Math.round(lerp(channel, target[index] ?? channel, part)))
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`
}

export function at<Item>(list: readonly Item[], index: number): Item {
  const item = list[index]
  if (item === undefined) throw new RangeError(`the headline show has no item ${String(index)}`)
  return item
}
