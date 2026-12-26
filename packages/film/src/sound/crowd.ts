import { clamp } from "../pose/numbers.js"
import type { Moment } from "./heard.js"

export type Grain = { readonly late: number; readonly pan: number; readonly loud: number; readonly up: number }

const heardAtMost = { still: 6, spin: 8, flip: 10, wave: 16, double: 24, burst: 26, gather: 28, drop: 22 } as const
export const alone: Grain = { late: 0, pan: 0, loud: 1, up: 0 }

export function crowdAt(
  { gesture, many, every, accents }: Moment,
  accent: number,
  roll: () => number,
): readonly Grain[] {
  const clones = Math.max(1, Math.round(gesture === "double" ? Math.min(many, 2 ** Math.min(accent, 12)) : many))
  if (clones === 1) return [alone]
  const waiting = gesture === "gather" && accent < accents.length - 1
  const count = Math.min(clones, waiting ? 6 : heardAtMost[gesture])
  const beat = Math.min(1, every > 0 ? every : 1)
  const small = 0.62 / (count - 1) ** 0.32
  const grain = (index: number): Grain => {
    const up = (index + 1) / count
    const wild = roll() * 2 - 1
    const loud = small * (0.65 + 0.5 * roll())
    switch (gesture) {
      case "wave":
        return { late: up * beat * 0.94, pan: -0.9 + 1.8 * up, loud: loud * 1.25, up }
      case "double":
        return { late: up * beat * 0.5, pan: wild * 0.95, loud, up }
      case "flip":
        return { late: up * beat * 0.4, pan: (index % 2 === 1 ? 1 : -1) * (0.3 + 0.6 * up), loud, up }
      case "spin":
        return { late: up * beat * 0.75, pan: Math.sin(up * 2 * Math.PI) * 0.9, loud, up }
      case "burst":
        return {
          late: 0.42 * up * up + 0.012 * roll(),
          pan: wild * (0.3 + 0.7 * up),
          loud: loud * (1.15 - 0.5 * up),
          up,
        }
      case "gather":
        if (up < 0.7) return { late: 0.035 * up, pan: wild, loud: loud * 1.1, up }
        return { late: 0.12 + 0.5 * (up - 0.7), pan: wild, loud: loud * 0.45, up }
      case "drop":
        return { late: (0.06 + 0.4 * up) * (0.6 + 0.4 * roll()), pan: wild * 0.9, loud: loud * (1.1 - 0.7 * up), up }
      case "still":
        return { late: 0.22 * up, pan: wild * 0.7, loud: loud * 0.6, up }
    }
  }
  return [alone, ...Array.from({ length: count - 1 }, (_, index) => grain(index))]
}

export function powerOf({ gesture, accents, strong, landing, amount }: Moment, accent: number): number {
  const moved = 0.75 + 0.25 * clamp(amount === 0 ? 0.6 : amount)
  if (landing !== null && accents[accent] === landing) return 1.15 * moved
  if (gesture === "double") return (0.6 + 0.4 * Math.min(1, accent / 4)) * moved
  if (gesture === "gather") return (0.4 + (0.3 * accent) / Math.max(1, accents.length - 1)) * moved
  if (accent === 0) return (strong ? 0.95 : 0.5) * moved
  return (accent % 2 === 1 ? 0.5 : 0.6) * moved
}
