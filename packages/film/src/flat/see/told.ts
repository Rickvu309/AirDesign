import { type Move, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { around, cornersIn, sightMatrix, zoomOf } from "../geometry.js"
import { moverOf } from "../motion.js"
import { textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import type { Fault } from "../plan/when.js"
import type { Played } from "../played.js"
import { sighterOf } from "../sight.js"
import { foundAt } from "../stood.js"
import { sizeOf } from "../worded.js"
import { lastBeat } from "./beats.js"
import { looksIn, type Staged } from "./staged.js"

type Jump = { readonly from: string; readonly to: string; readonly by: number }
type Short = { readonly layer: string; readonly seconds: number; readonly needs: number }
type Play = { readonly layer: string; readonly start: number; readonly end: number; readonly press?: true }
export type ToldShot = {
  readonly id: string
  readonly faults: readonly Fault[]
  readonly carried?: number
  readonly join?: string
  readonly jumps: readonly Jump[]
  readonly idle: readonly number[]
  readonly short: readonly Short[]
  readonly tallest: number
  readonly speaks: boolean
  readonly plays: readonly Play[]
}

const near = 0.12
const still = 0.0015
const seen = 0.5
const effectWithin = 1
const reading = {
  step: 0.25,
  next: 0.05,
  speed: 0.08,
  words: 3,
  letter: 0.04,
  each: 0.2,
  start: 0.2,
  opaque: 0.9,
} as const

const wordsIn = (layer: Resolved) => textOf(layer).split(/\s+/).filter(Boolean).length

function placesIn({ shot, kept }: Pick<Played, "shot" | "kept">) {
  const mover = moverOf(shot, kept.steered)
  const sightOf = sighterOf(shot, moverOf(shot))
  const paths = pathsIn(shot.layers)
  const tall = shot.size.h / shot.size.w
  const placeAt = (id: string, beat: number) => {
    const found = foundAt(paths.get(id)!, mover, beat)
    const matrix = multiplyMatrix(sightMatrix(sightOf(found.top, beat), 1, tall), found.matrix)
    const place = around(cornersIn(matrix, { x: 0, y: 0, w: found.node.box.w, h: found.node.box.h }))
    return { ...place, opacity: found.opacity, letter: (zoomOf(matrix) * sizeOf(found.node)) / tall }
  }
  return { paths, placeAt, tall }
}

type Places = ReturnType<typeof placesIn>

const wordings = ["typed", "reveal", "mask", "text", "count"] as const

function hides({ by, part, from, to, steps = [] }: Move, inner: boolean): boolean {
  if (inner && (by !== undefined || part !== undefined)) return true
  return [from, to, ...steps].some((pose) => wordings.some((name) => pose?.[name] !== undefined))
}

function hiding({ directed, plan }: Staged, path: readonly Resolved[]) {
  return path.flatMap(({ id }, level) =>
    (directed.motion[id]?.moves ?? [])
      .filter((move) => hides(move, level === path.length - 1))
      .map((move) => ({
        ...plan.spans.get(id)!.get(move.id)!,
        comes: move.from !== undefined || move.steps !== undefined,
      })),
  )
}

function jumpsInto(staged: Staged, before: Staged, now: Places, was: Places): readonly Jump[] {
  const { same, join } = staged.played.own
  if (join !== undefined && join.how !== "fade") return []
  const pairs = same?.pairs ?? []
  const [left, came] = [new Set(pairs.map(({ from }) => from)), new Set(pairs.map(({ to }) => to))]
  const carried = (path: readonly Resolved[], ids: ReadonlySet<string>) => path.some(({ id }) => ids.has(id))
  const jumps: Jump[] = []
  for (const [to, path] of now.paths) {
    const words = textOf(path.at(-1)!)
    if (words === "" || carried(path, came) || hiding(staged, path).some(({ comes }) => comes)) continue
    const alike = [...was.paths].filter(([, other]) => textOf(other.at(-1)!) === words && !carried(other, left))
    if (alike.length !== 1) continue
    const [from] = alike[0]!
    const [here, there] = [now.placeAt(to, 0), was.placeAt(from, before.plan.shot.beats - lastBeat)]
    if (here.opacity < seen || there.opacity < seen) continue
    const by = Math.hypot(here.x - there.x, here.y - there.y, here.h - there.h)
    if (by > still && by < near) jumps.push({ from, to, by })
  }
  return jumps
}

function idleIn({ directed, plan: { shot, spans, presses } }: Staged, joined: boolean): readonly number[] {
  return presses.flatMap((press) => {
    const { at, by, on } = press
    const soon = (beat: number) => beat >= at - lastBeat && beat <= at + effectWithin
    const answers = Object.entries(directed.motion).flatMap(([layer, { moves }]) =>
      moves.flatMap((move) => {
        const own = layer === by && (by !== on || move.id === press.move)
        const gives = layer === on && move.back === true
        return own || gives ? [] : [spans.get(layer)!.get(move.id)!.start]
      }),
    )
    const looks = looksIn(directed).map(({ start }) => start)
    return [...answers, ...looks].some(soon) || (joined && soon(shot.beats)) ? [] : [at]
  })
}

function readIn(staged: Staged, { paths, placeAt, tall }: Places, bpm: number) {
  const { beats } = staged.plan.shot
  const short: Short[] = []
  const pace = (reading.speed * reading.next * 60) / bpm
  let tallest = 0
  for (const [layer, path] of paths) {
    const words = wordsIn(path.at(-1)!)
    if (words === 0) continue
    const hidden = hiding(staged, path)
    let [read, high] = [0, 0]
    for (let beat = reading.step / 2; beat < beats; beat += reading.step) {
      if (hidden.some(({ start, end, comes }) => beat < end && (comes || beat > start))) continue
      const { x, y, w, h, opacity, letter } = placeAt(layer, beat)
      const inside = x > -still && y > -still && x + w < 1 + still && y + h < tall + still
      if (opacity < reading.opaque || !inside) continue
      const next = placeAt(layer, beat + reading.next)
      if (Math.hypot(next.x - x, next.y - y, next.w - w) > pace) continue
      read += reading.step
      high = Math.max(high, letter)
    }
    tallest = Math.max(tallest, high)
    const [seconds, needs] = [(read * 60) / bpm, reading.start + words * reading.each]
    if (words >= reading.words && high >= reading.letter && seconds < needs) short.push({ layer, seconds, needs })
  }
  return { short, tallest, speaks: [...paths.values()].some((path) => wordsIn(path.at(-1)!) > 0) }
}

function playsIn({ plan: { spans, presses } }: Staged): readonly Play[] {
  const all = [...spans].flatMap(([layer, own]) =>
    [...own.values()].map(({ start, end }): Play => {
      const press = presses.some(({ by, at }) => by === layer && at > start && at <= end)
      return { layer, start, end, ...(press ? { press } : {}) }
    }),
  )
  return all.toSorted((one, other) => one.start - other.start || one.end - other.end)
}

export function toldOf(
  staged: readonly (Staged | undefined)[],
  bpm: number,
  shots: readonly number[],
): readonly ToldShot[] {
  const places = new Map<Staged, Places>()
  const alone = (each: Staged) => {
    const held = places.get(each) ?? placesIn({ shot: each.plan.shot, kept: {} })
    places.set(each, held)
    return held
  }
  return shots.flatMap((at) => {
    const each = staged[at]
    if (each === undefined) return []
    const { plan, played, before } = each
    const { own } = played
    return [
      {
        id: own.id,
        faults: plan.faults,
        ...(before === undefined ? {} : { carried: own.same?.pairs.length ?? 0 }),
        ...(own.join === undefined ? {} : { join: own.join.how }),
        jumps: before === undefined ? [] : jumpsInto(each, before, alone(each), alone(before)),
        idle: idleIn(each, at < staged.length - 1),
        ...readIn(each, placesIn(played), bpm),
        plays: playsIn(each),
      },
    ]
  })
}
