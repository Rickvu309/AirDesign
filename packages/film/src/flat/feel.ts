import type { Ease, Feel } from "./shot.js"

const settled = (raw: (time: number) => number) => {
  const end = raw(1)
  return (time: number) => raw(time) / end
}

const calm = (speed: number) => settled((time) => 1 - (1 + speed * time) * Math.exp(-speed * time))

const laden = (speed: number) =>
  settled((time) => {
    const x = speed * time
    return 1 - (1 + x + (x * x) / 2 + x ** 3 / 6) * Math.exp(-x)
  })

const sprung = (speed: number, damping: number) => {
  const swing = speed * Math.sqrt(1 - damping * damping)
  return settled(
    (time) =>
      1 -
      Math.exp(-damping * speed * time) *
        (Math.cos(swing * time) + ((damping * speed) / swing) * Math.sin(swing * time)),
  )
}

const feels: Readonly<Record<Feel, (time: number) => number>> = {
  soft: calm(9),
  guided: (time) => time ** 3 * (time * (time * 6 - 15) + 10),
  snappy: sprung(15, 0.78),
  heavy: laden(12),
  bouncy: sprung(17, 0.42),
  whip: (time) => (time < 0.5 ? 16 * time ** 5 : 1 - 16 * (1 - time) ** 5),
  even: (time) => time,
  cut: () => 0,
}

const bend = (one: number, two: number, t: number) =>
  3 * (1 - t) * (1 - t) * t * one + 3 * (1 - t) * t * t * two + t * t * t

function bent([x1, y1, x2, y2]: readonly [number, number, number, number], time: number): number {
  let [low, high] = [0, 1]
  for (let step = 0; step < 30; step++) {
    const at = (low + high) / 2
    if (bend(x1, x2, at) < time) low = at
    else high = at
  }
  return bend(y1, y2, (low + high) / 2)
}

function curveOf(ease: Ease): (time: number) => number {
  if (typeof ease === "string") return feels[ease]
  if ("spring" in ease) return sprung(16, 1 - 0.75 * Math.min(1, Math.max(0.01, ease.spring)))
  return (time) => bent(ease, time)
}

export const isFeel = (ease: Ease): boolean => (typeof ease === "string" ? Object.hasOwn(feels, ease) : true)

export const feelAt = (ease: Ease, time: number): number => (time <= 0 ? 0 : time >= 1 ? 1 : curveOf(ease)(time))

export function onceThere(ease: Ease): (time: number) => number {
  const looks = 400
  const first = Array.from({ length: looks }, (_, at) => (at + 1) / looks).find((time) => feelAt(ease, time) >= 1)
  return (time) => (time >= (first ?? 1) ? 1 : feelAt(ease, time))
}
