import type { Move } from "@airdesign/doom"
import type { Carry, Cue } from "../shot.js"
import { comes, says, shifts, type Spot, type Spots, type spotsOf, type Travel } from "./spots.js"
import { charsOf } from "./text.js"
import type { Moves, Spans } from "./when.js"

type Told = Parameters<typeof spotsOf>[0] &
  Spots & {
    readonly motion: Moves
    readonly spans: Spans
    readonly cues: readonly (Cue & { readonly muted?: true })[]
    readonly carry?: Carry | undefined
    readonly before?: unknown
  }
type Brought = { readonly at: number; readonly layer: string; readonly move: Move }
type Name = Omit<Brought, "move"> & { readonly move?: Move }

const tall = 0.05
const alike = 0.97
const latest = 10
const brings = { way: 0.06, grows: 1.25 } as const
const events: ReadonlySet<string> = new Set(["click", "keys", "tick"])
const step = 0.1

const fills = ({ seen, high, x, y, wide }: Spot, full: number) =>
  seen && high > full * 0.6 && Math.abs(x - 0.5) < 0.55 - wide / 2 && Math.abs(y - 0.5) < 0.55 - high / 2

export function nameIn(told: Told): Name | undefined {
  const { shot } = told
  return [0.02, 1, 2].flatMap((left) => (left < shot.beats ? (nameAt(told, shot.beats - left) ?? []) : []))[0]
}

function nameAt(told: Told, ends: number): Name | undefined {
  const { shot, paths, motion, spans, cues, mover, carry, lineOf, spotOf, travelsOf } = told

  function broughtBy(layer: string, move: Move): number | undefined {
    const span = spans.get(layer)!.get(move.id)!
    const { start } = span
    const end = Math.min(span.end, ends)
    if (start >= ends || move.back === true) return undefined
    const keys = cues.find((cue) => cue.sound === "keys" && cue.layer === layer && cue.move === move.id)
    if (keys !== undefined) return keys.each?.at(-1)?.at ?? keys.at
    const soon = start + Math.min(1, end - start) * 0.6
    const [first] = move.steps ?? []
    const from = move.from ?? first
    const pieces = move.by !== undefined || move.part !== undefined || says(move, ["mask"])
    if (pieces) return from !== undefined && comes.some((key) => Object.hasOwn(from, key)) ? soon : undefined
    if (says(move, ["text"])) return soon
    const shown = (beat: number) => mover.now(layer, beat).opacity * mover.now(layer, beat).reveal
    const fresh = shown(start) < 0.5 && shown(end) >= 0.5
    const travels = says(move, shifts) ? travelsOf(layer, move, span) : []
    const lands = ({ way, grows, slow, to }: Travel) =>
      to.seen && !slow && (way >= brings.way || grows >= brings.grows || (fresh && way >= 0.008))
    return travels.findLast(lands)?.at ?? (fresh ? soon : undefined)
  }

  const words = [...paths].flatMap(([layer, path]) => {
    const said = charsOf(path.at(-1)!)
    const counts = motion[layer]?.moves.some((move) => says(move, ["count"])) === true
    if (!/\p{L}/u.test(said) || counts || spotOf(layer, ends)?.seen !== true) return []
    return [{ layer, path, high: lineOf(layer, ends) }]
  })
  const tallest = Math.max(tall, ...words.map(({ high }) => high))
  const names = words
    .filter(({ high }) => high >= tallest * alike)
    .map(({ layer, path }): Name => {
      const { high } = spotOf(layer, ends)!
      const brings = carry?.pairs.find(({ to }) => path.some(({ id }) => id === to))
      const least = brings === undefined ? 0 : (brings.at ?? 0) + (brings.beats ?? carry!.beats) * 0.8
      let shown = ends
      while (shown > 0) {
        const spot = spotOf(layer, shown)
        if (spot === undefined || !fills(spot, high)) break
        shown -= step
      }
      const own = path.flatMap(({ id }) =>
        (motion[id]?.moves ?? []).flatMap((move): Brought[] => {
          const at = broughtBy(id, move)
          return at === undefined ? [] : [{ layer: id, move, at }]
        }),
      )
      const last = own.toSorted((one, other) => other.at - one.at)[0]
      const seen = Math.max(least, shown)
      return last === undefined || seen > last.at ? { layer, at: seen } : last
    })
  const name = names.toSorted((one, other) => other.at - one.at)[0]
  if (name === undefined || shot.beats - name.at > latest || (name.at === 0 && told.before === undefined))
    return undefined
  const goesOn = cues.some(
    ({ sound, at, each, muted }) => muted !== true && events.has(sound) && (each?.at(-1)?.at ?? at) > name.at + 0.1,
  )
  return goesOn ? undefined : name
}
