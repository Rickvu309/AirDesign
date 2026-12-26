import type { Move } from "@airdesign/doom"
import { zoomOf } from "../geometry.js"
import type { Mover } from "../motion.js"
import type { CameraKey, FlatShot, Sight } from "../shot.js"
import { sighterOf } from "../sight.js"
import { framesAt } from "./out.js"
import { type pathsIn, placeOf, type Where } from "./stand.js"
import { lineHeight } from "./text.js"
import { lengthOf, type Span } from "./when.js"

type Box = { readonly x: number; readonly y: number; readonly wide: number; readonly high: number }
export type Spot = Box & { readonly seen: boolean }
export type Travel = {
  readonly start: number
  readonly at: number
  readonly end: number
  readonly from: Spot
  readonly to: Spot
  readonly way: number
  readonly grows: number
  readonly slow: boolean
  readonly crosses: boolean
  readonly passes?: boolean
}
type Staged = {
  readonly shot: Pick<FlatShot, "id" | "size" | "layers" | "beats" | "ground" | "depth">
  readonly paths: ReturnType<typeof pathsIn>
  readonly mover: Mover
  readonly where: Where
  readonly camera: readonly CameraKey[]
  readonly out: NonNullable<FlatShot["out"]>
}

export const shifts = ["x", "y", "scale", "scaleX", "scaleY", "w", "h", "on", "as", "lift"] as const
export const comes = ["opacity", "mask", "reveal", "x", "y", "scale", "blur"] as const
const samples = 32
const nearly = 0.04
const seenFrom = 0.15
const drifts = 0.15
const instant = 1e-3
const rests = 0.12
const passing = 0.06
const picture: Box = { x: 0.5, y: 0.5, wide: 1, high: 1 }
const through = { beats: 0.05, share: 0.3 } as const

export const kept = (value: number, least = 0, top = 1) => Math.min(top, Math.max(least, value))
const posesOf = ({ from, to, steps = [] }: Move) => [from, to, ...steps].filter((pose) => pose !== undefined)
export const says = (move: Move, names: readonly (keyof NonNullable<Move["to"]>)[]) =>
  posesOf(move).some((pose) => names.some((name) => Object.hasOwn(pose, name)))
export const between = (one: Box, other: Box) => Math.hypot(one.x - other.x, one.y - other.y)
export const sizeOf = ({ wide, high }: Box) => Math.max(1e-4, Math.sqrt(wide * high))
export const ratio = (one: number, other: number) => Math.max(one, other) / Math.min(one, other)
export const placed = ({ x, y }: Spot) => ({ pan: kept(x * 1.4 - 0.7, -0.7, 0.7), up: kept(1 - y) })
export const isSlow = (much: number, beats: number) => much < drifts * beats

function legsOf(move: Move, { start, end }: Span): readonly Span[] {
  const { once } = lengthOf(move)
  const half = move.back === true ? [once / 2] : []
  const inside = move.steps === undefined ? [0, ...half, once] : [0, ...move.steps.map(({ at }) => at)]
  const marks = [...new Set(inside)].toSorted((one, other) => one - other)
  const legs = Array.from({ length: 1 + (move.repeat ?? 0) }, (_, turn) =>
    marks.slice(1).map((mark, at) => ({ start: start + turn * once + marks[at]!, end: start + turn * once + mark })),
  ).flat()
  return legs.map((leg, at) => ({
    start: at === 0 ? leg.start : leg.start + instant,
    end: at === legs.length - 1 ? end : leg.end - instant,
  }))
}

export function spotsOf({ shot, paths, mover, where, camera, out }: Staged) {
  const sighted = sighterOf({ ...shot, camera }, mover)
  const tall = shot.size.h / shot.size.w

  const boxIn = (stand: NonNullable<ReturnType<Where>>, { x, y, w }: Sight): Box => {
    const box = placeOf(stand)
    const [wide, high] = [box.w / w, box.h / w / tall]
    return { x: (box.x - x) / w + 0.5 + wide / 2, y: (box.y - y) / w / tall + 0.5 + high / 2, wide, high }
  }
  const boxOf = (layer: string, beat: number, sight: Sight, stands = where): Box | undefined => {
    const stand = stands(layer, beat)
    return stand && boxIn(stand, sight)
  }
  const meets = (one: Box, other: Box) =>
    Math.abs(one.x - other.x) < (one.wide + other.wide) / 2 && Math.abs(one.y - other.y) < (one.high + other.high) / 2

  function shows(layer: string, beat: number, box: Box, sight: Sight, stands = where): boolean {
    if (!meets(box, picture) || box.wide * box.high <= 1e-6) return false
    const path = paths.get(layer) ?? []
    if (path.reduce((held, { id }) => held * mover.now(id, beat).opacity, 1) <= seenFrom) return false
    return framesAt(out, path, beat).frames.every(({ id }) => {
      const window = boxOf(id, beat, sight, stands)
      return window === undefined || meets(box, window)
    })
  }

  function spotOf(layer: string, beat: number, sight: Sight = sighted(null, beat), stands = where): Spot | undefined {
    const box = boxOf(layer, beat, sight, stands)
    return box && { ...box, seen: shows(layer, beat, box, sight, stands) }
  }

  function travelOf(layer: string, { start, end }: Span): Travel | undefined {
    const sight = sighted(null, end)
    const [from, to] = [spotOf(layer, start, sight), spotOf(layer, end, sight)]
    if (from === undefined || to === undefined) return undefined
    const [way, size, grows] = [between(from, to), Math.abs(sizeOf(from) - sizeOf(to)), ratio(sizeOf(from), sizeOf(to))]
    let [at, crosses] = [end, from.seen || to.seen]
    for (let step = 1; step < samples; step += 1) {
      const beat = start + ((end - start) * step) / samples
      const now = boxOf(layer, beat, sight)!
      crosses ||= shows(layer, beat, now, sight)
      if (between(now, to) > way * nearly + 1e-4 || Math.abs(sizeOf(now) - sizeOf(to)) > size * nearly + 1e-4) continue
      at = beat
      break
    }
    return { start, at, end, from, to, way, grows, slow: isSlow(way + Math.log(grows), at - start), crosses }
  }

  function stirsOf(layer: string, { start, end }: Span): readonly Travel[] {
    const sight = sighted(null, end)
    const step = Math.max(0.05, (end - start) / 80)
    const legs: Span[] = []
    let [from, still, last]: [number | undefined, number, Box | undefined] = [undefined, start, undefined]
    for (let beat = start; beat < end + step; beat += step) {
      const at = Math.min(beat, end)
      const now = boxOf(layer, at, sight)
      if (now === undefined) return []
      const moves = last !== undefined && between(now, last) + Math.abs(sizeOf(now) - sizeOf(last)) > 1e-4
      if (moves) from ??= Math.max(start, at - step)
      if (moves) still = at
      else if (from !== undefined && at - still >= rests) {
        legs.push({ start: from, end: still })
        from = undefined
      }
      last = now
    }
    if (from !== undefined) legs.push({ start: from, end: still })
    return legs.flatMap((leg) => (leg.end - leg.start <= instant ? [] : (travelOf(layer, leg) ?? [])))
  }

  function goesOn(layer: string, one: Span, other: Span): boolean {
    const sight = sighted(null, one.end)
    const spots = [one.start, one.end - through.beats, one.end, other.start + through.beats, other.end].map((beat) =>
      boxOf(layer, beat, sight),
    )
    const [first, before, mark, after, last] = spots
    if (first === undefined || before === undefined || mark === undefined || after === undefined || last === undefined)
      return false
    const usual = (from: Box, to: Box, { start, end }: Span) => (between(from, to) / (end - start)) * through.beats
    return (
      between(before, mark) > through.share * usual(first, mark, one) + 1e-5 &&
      between(mark, after) > through.share * usual(mark, last, other) + 1e-5 &&
      between(before, after) > 0.7 * (between(before, mark) + between(mark, after))
    )
  }

  function travelsOf(layer: string, move: Move, span: Span): readonly Travel[] {
    const joined: Span[] = []
    for (const leg of legsOf(move, span)) {
      if (leg.end - leg.start <= instant) continue
      const last = joined.at(-1)
      const long = last !== undefined && Math.min(last.end - last.start, leg.end - leg.start) > 2 * through.beats
      if (long && goesOn(layer, last, leg)) joined[joined.length - 1] = { start: last.start, end: leg.end }
      else joined.push(leg)
    }
    const travels = joined.flatMap((leg) => travelOf(layer, leg) ?? [])
    return travels.map((travel, at) => {
      const next = travels[at + 1]
      return { ...travel, passes: next !== undefined && next.way >= passing && next.start - travel.at < rests }
    })
  }

  function rolledOf(layer: string, { start, end }: Span): number {
    const stand = where(layer, end)
    if (stand === undefined) return 0
    const deep = Math.abs(mover.now(layer, end).scroll - mover.now(layer, start).scroll)
    return (deep * zoomOf(stand.matrix)) / sighted(null, end).w
  }

  const lineOf = (layer: string, beat: number): number => {
    const [node, stand] = [paths.get(layer)?.at(-1), where(layer, beat)]
    if (node === undefined || stand === undefined) return 0
    return (lineHeight(node) * zoomOf(stand.matrix)) / sighted(null, beat).w / tall
  }

  return { sighted, spotOf, stirsOf, travelsOf, rolledOf, lineOf }
}

export type Spots = ReturnType<typeof spotsOf>
