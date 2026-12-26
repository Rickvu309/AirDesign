import type { Heard } from "./heard.js"
import type { Voice } from "./kit.js"
import type { Bed } from "./pad.js"
import { type Bar, diceOf, type Plan } from "./plan.js"
import type { Room } from "./room.js"

export type Hit = Omit<Voice, "at" | "rate"> & {
  readonly bus: "drum" | "tone"
  readonly name: string
  readonly beat: number
  readonly ms: number
}
type Dip = { readonly beat: number; readonly depth: number }
export type Part = {
  readonly hits: readonly Hit[]
  readonly dips: readonly Dip[]
  readonly room: Room
  readonly bed?: Bed
}
export type Track = (film: Heard, plan: Plan) => Part

type Touch = Partial<Pick<Hit, "ms" | "pan" | "soft" | "wet" | "len" | "turn">> & { readonly tight?: boolean }
type Feel = { readonly swing: number; readonly loose: number; readonly room: Room }

const sixteenth = 0.25
export const sixteenths: readonly number[] = Array.from({ length: 16 }, (_, step) => step)
export const eighths = sixteenths.filter((step) => step % 2 === 0)

export function penOf(film: Heard, { hushes }: Plan, { swing, loose, room }: Feel) {
  const hits: Hit[] = []
  const dips: Dip[] = []
  const turns = new Map<string, number>()

  function open(bar: Bar, index: number) {
    const roll = diceOf(`${film.music}|${bar.shot.id}|${String(index)}`)

    function put(bus: Hit["bus"], name: string, step: number, db: number, touch: Touch & { note?: number } = {}) {
      const inside = step * sixteenth - bar.phase
      if (inside < -1e-6 || inside >= bar.beats - 1e-6) return null
      const straight = bar.at + inside
      if (hushes.some(({ from, to }) => straight >= from - 1e-6 && straight < to - 1e-6)) return null
      const beat = straight + (Math.abs(step % 2) === 1 ? swing * sixteenth : 0)
      const strong = Math.abs(step % 4) < 1e-6
      const { tight = false, ...rest } = touch
      const turn = (turns.get(name) ?? Math.floor(roll() * 7)) + 1
      turns.set(name, turn)
      const early = tight || step === 0 || inside < 1e-6 ? 0 : (roll() - 0.45) * loose * (strong ? 0.5 : 1)
      const uneven = tight ? 0 : (roll() - 0.5) * (strong ? 1.2 : 2.6)
      hits.push({ bus, name, beat, ms: early, db: db + uneven, turn, ...rest })
      return beat
    }

    const drum = (name: string, steps: readonly number[], db: number, touch: Touch = {}) => {
      for (const step of steps) put("drum", name, step, db, touch)
    }
    const tone = (name: string, step: number, note: number, db: number, touch: Touch = {}) => {
      const left = bar.kind === "final" ? 99 : bar.phase + bar.beats - step * sixteenth
      put("tone", name, step, db, { note, ...touch, len: Math.max(0.12, Math.min(touch.len ?? 99, left)) })
    }
    return {
      roll,
      drum,
      tone,
      kick(name: string, steps: readonly number[], db: number, depth: number) {
        for (const step of steps) {
          const beat = put("drum", name, step, db, { tight: true })
          if (beat !== null) dips.push({ beat, depth })
        }
      },
      bass(step: number, note: number, len: number, db: number, under: number) {
        tone("bass", step, note, db, { len })
        tone("sub", step, note, db + under, { len: Math.max(0.2, len * 0.92), tight: true })
      },
      wide(name: string, step: number, db: number, spread: number, touch: Touch = {}) {
        put("drum", name, step, db - 2, { ...touch, pan: -spread })
        put("drum", name, step, db - 2, { ...touch, pan: spread })
      },
    }
  }
  return { open, part: (): Part => ({ hits, dips, room }) }
}

export type Page = ReturnType<ReturnType<typeof penOf>["open"]>

export function keyBelow(key: number, top: number): number {
  const step = ((Math.round(key) % 12) + 12) % 12
  return step > top ? step - 12 : step
}

export const climbAt = ({ at, phase, shot }: Bar, step: number): number =>
  Math.min(1, (at + step * sixteenth - phase - shot.from) / shot.beats)

export const lastStep = ({ beats, phase }: Bar): number => (beats + phase) * 4
export const pick = <Item>(items: readonly Item[], index: number): Item => items[index % items.length]!
