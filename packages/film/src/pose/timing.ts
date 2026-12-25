import type { Actor, Ease } from "../film.js"

type Moving = { readonly move: Actor["move"]; readonly beats: number }

export function accentsOf({ move, beats }: Moving): number[] {
  if (move.how === "still" || move.how === "float") return [0]
  const first = move.how === "drop" ? Math.min(1, beats / 2) : 0
  const step = Math.max(move.every, 1 / 8)
  const accents = [first]
  for (let next = first + step; next < beats - 1e-6; next += step) accents.push(next)
  return accents
}

export function landingOf(moving: Moving): number | null {
  const accents = accentsOf(moving)
  if (moving.move.how === "gather") return accents.at(-1)!
  return moving.move.how === "drop" ? accents[0]! : null
}

const curves: Readonly<Record<Ease, (t: number) => number>> = {
  glide: (t) => t * t * (3 - 2 * t),
  push: (t) => 1 - (1 - t) ** 3,
  whip: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - 16 * (1 - t) ** 5),
  even: (t) => t,
}

export const eased = (how: Ease, t: number): number => curves[how](t)
