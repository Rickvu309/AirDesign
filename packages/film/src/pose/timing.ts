import type { Actor, Ease, Move } from "../film.js"

type Moving = { readonly move: Actor["move"]; readonly beats: number }

const once: ReadonlySet<Move> = new Set(["still", "float", "wake", "roll", "melt", "open", "orbit", "turn"])

export function accentsOf({ move, beats }: Moving): number[] {
  if (once.has(move.how)) return [0]
  const first = move.how === "drop" ? Math.min(1, beats / 2) : 0
  const step = Math.max(move.every, 1 / 8)
  const accents = [first]
  for (let next = first + step; next < beats - 1e-6; next += step) accents.push(next)
  return accents
}

export function landingOf(moving: Moving): number | null {
  const accents = accentsOf(moving)
  if (moving.move.how === "gather" || moving.move.how === "assemble") return accents.at(-1)!
  return moving.move.how === "drop" ? accents[0]! : null
}

const curves: Readonly<Record<Ease, (t: number) => number>> = {
  glide: (t) => t * t * (3 - 2 * t),
  push: (t) => 1 - (1 - t) ** 3,
  whip: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - 16 * (1 - t) ** 5),
  even: (t) => t,
  snap: (t) => 1 - (1 - t) ** 6,
  spring: (t) => 1 - Math.exp(-6.5 * t) * Math.cos(2.5 * Math.PI * t),
}

export const eased = (how: Ease, t: number): number => curves[how](t)
