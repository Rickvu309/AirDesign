import type { Move, Resolved } from "@airdesign/doom"
import { textOf } from "../plan/plan.js"
import { lastBeat } from "./beats.js"
import { forPhones, type Side, tiny, underButtons } from "./framing.js"
import { type Places, seen, still } from "./places.js"
import { isWhole } from "./shown.js"
import type { Staged } from "./staged.js"

export type Jump = { readonly from: string; readonly to: string; readonly by: number }
export type Short = {
  readonly layer: string
  readonly seconds: number
  readonly needs: number
  readonly outside?: number
}
export type Framed = {
  readonly layer: string
  readonly why: "cut" | "tiny" | Side
  readonly beat: number
  readonly high: number
}
type Stays = ReadonlyMap<string, string>

const near = 0.12
const gone = 0.1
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

const edge = { tall: 0.08, over: 0.03, room: 0.015, seconds: 0.5 } as const
export const touching = (reads: ReadonlyMap<string, Read>) =>
  [...reads].flatMap(([layer, { edges }]) => (edges >= edge.seconds ? [layer] : []))

const wordsIn = (layer: Resolved) => textOf(layer).split(/\s+/).filter(Boolean).length

type Said = NonNullable<Move["from"]>
const covered = (pose: Said | undefined, parts: boolean) =>
  pose !== undefined &&
  (pose.mask === true ||
    (pose.typed ?? 1) < 1 ||
    (pose.reveal ?? 1) < 1 ||
    (parts && ((pose.opacity ?? 1) < reading.opaque || (pose.scale ?? 1) <= gone)))
const rewrites = (pose: Said | undefined) => pose?.text !== undefined || pose?.count !== undefined

export function hiding({ directed, plan }: Staged, path: readonly Resolved[]) {
  return path.flatMap(({ id }, level) =>
    (directed.motion[id]?.moves ?? []).flatMap((move) => {
      const { by, part, from, to, steps = [], back } = move
      const parts = by !== undefined || part !== undefined
      if (parts && level < path.length - 1 && by !== "child") return []
      const poses = [from, to, ...steps]
      const changes = poses.some(rewrites)
      if (!changes && !poses.some((pose) => covered(pose, parts))) return []
      return [
        {
          ...plan.spans.get(id)!.get(move.id)!,
          comes: covered(from ?? steps[0], parts),
          goes: back !== true && covered(to ?? steps.at(-1), parts),
          changes,
        },
      ]
    }),
  )
}

const shares = (path: readonly Resolved[], ids: ReadonlySet<string>) => path.some(({ id }) => ids.has(id))

type Pair = readonly [now: Places, was: Places]

export function jumpsInto(staged: Staged, before: Staged, [now, was]: Pair, stays: Stays): readonly Jump[] {
  const { same, join } = staged.played.own
  if (join !== undefined && join.how !== "fade") return []
  const pairs = same?.pairs ?? []
  const [left, came] = [new Set(pairs.map(({ from }) => from)), new Set(pairs.map(({ to }) => to))]
  const matched = new Set(stays.values())
  const jumps: Jump[] = []
  const sayings = (places: Places, words: string) =>
    [...places.paths].filter(([, path]) => textOf(path.at(-1)!) === words)
  for (const [to, path] of now.paths) {
    const words = textOf(path.at(-1)!)
    if (words === "" || stays.has(to) || shares(path, came) || sayings(now, words).length > 1) continue
    if (hiding(staged, path).some(({ comes, changes }) => comes || changes)) continue
    const alike = sayings(was, words)
    const [from, other] = alike[0] ?? []
    if (alike.length !== 1 || from === undefined || other === undefined) continue
    if (matched.has(from) || shares(other, left)) continue
    if (hiding(before, other).some(({ goes, changes }) => goes || changes)) continue
    const [here, there] = [now.placeAt(to, 0), was.placeAt(from, before.plan.shot.beats - lastBeat)]
    if (here.opacity < seen || there.opacity < seen) continue
    const by = Math.hypot(here.x - there.x, here.y - there.y, here.h - there.h)
    if (by > still && by < near) jumps.push({ from, to, by })
  }
  return jumps
}

export type Reading = { readonly start: number; readonly end: number }

export function readingsIn(staged: Staged, places: Places, bpm: number) {
  const { paths, tall, beats } = places
  const resting = restingIn(staged, places, bpm)
  return [...paths].flatMap(([layer, path]) => {
    const words = wordsIn(path.at(-1)!)
    if (words < reading.words) return []
    const placeAt = resting(layer)
    const over: Reading[] = []
    let high = 0
    for (let start = 0; start < beats; start += reading.step) {
      const place = placeAt(start + reading.step / 2)
      if (place === undefined) continue
      const { x, y, w, h, letter } = place
      if (x <= -still || y <= -still || x + w >= 1 + still || y + h >= tall + still) continue
      high = Math.max(high, letter)
      const end = Math.min(beats, start + reading.step)
      const last = over.at(-1)
      if (last?.end === start) over.splice(-1, 1, { start: last.start, end })
      else over.push({ start, end })
    }
    return high < reading.letter ? [] : [{ over, seconds: reading.start + words * reading.each }]
  })
}

type Read = {
  readonly words: number
  readonly seconds: number
  readonly outside: number
  readonly high: number
  readonly edges: number
  readonly wide: number
  readonly clear: number
  readonly under: { readonly side: Side; readonly beat: number } | undefined
  readonly cutAt: number | undefined
}

export function isSteady({ placeAt }: Pick<Places, "placeAt">, layer: string, beat: number, bpm: number): boolean {
  const [now, next] = [placeAt(layer, beat), placeAt(layer, beat + reading.next)]
  return Math.hypot(next.x - now.x, next.y - now.y, next.w - now.w) <= (reading.speed * reading.next * 60) / bpm
}

function restingIn(staged: Staged, places: Places, bpm: number) {
  const { paths, placeAt, tall } = places
  return (layer: string) => {
    const hidden = hiding(staged, paths.get(layer)!)
    return (beat: number) => {
      if (hidden.some(({ start, end, comes, goes }) => (comes || beat > start) && (goes || beat < end)))
        return undefined
      const place = placeAt(layer, beat)
      const { x, y, w, h, opacity } = place
      if (opacity < reading.opaque || x >= 1 || y >= tall || x + w <= 0 || y + h <= 0) return undefined
      return isSteady(places, layer, beat, bpm) ? place : undefined
    }
  }
}

export function readIn(staged: Staged, places: Places, own: Places, bpm: number): ReadonlyMap<string, Read> {
  const { paths, standAt, tall, beats } = places
  const resting = restingIn(staged, places, bpm)
  const reads = new Map<string, Read>()
  for (const [layer, path] of paths) {
    const said = textOf(path.at(-1)!).trim()
    const words = wordsIn(path.at(-1)!)
    if (words === 0 || !own.paths.has(layer)) continue
    const placeAt = resting(layer)
    let [read, outside, high, edges, wide, clear] = [0, 0, 0, 0, 0, 0]
    let under: Read["under"]
    let cutAt: number | undefined
    for (let beat = reading.step / 2; beat < beats; beat += reading.step) {
      const place = placeAt(beat)
      if (place === undefined) continue
      const { x, y, w, h, letter } = place
      high = Math.max(high, letter)
      const [left, right] = [x, 1 - x - w]
      if (letter >= edge.tall && [left, right].every((room) => room > -edge.over && room < edge.room))
        edges += reading.step
      wide = Math.max(wide, letter * tall)
      const isInside = x > -still && y > -still && x + w < 1 + still && y + h < tall + still
      if (!isInside && !isWhole(standAt(layer, beat), said, tall)) {
        outside += reading.step
        cutAt ??= beat
        continue
      }
      read += reading.step
      const side = underButtons({ x, y, w, h }, tall)
      if (side === undefined) clear += reading.step
      else under ??= { side, beat }
    }
    const lasting = (long: number) => (long * 60) / bpm
    reads.set(layer, {
      ...{ words, high, wide, under, cutAt },
      ...{ seconds: lasting(read), outside: lasting(outside), edges: lasting(edges), clear: lasting(clear) },
    })
  }
  return reads
}

function goesOnFrom({ played }: Staged, to: string, [now, was]: Pair, stays: Stays): string | undefined {
  const held = stays.get(to)
  if (held !== undefined) return held
  const path = now.paths.get(to)!
  const words = textOf(path.at(-1)!)
  for (const pair of played.own.same?.pairs ?? []) {
    if (!path.some(({ id }) => id === pair.to)) continue
    for (const [from, other] of was.paths)
      if (other.some(({ id }) => id === pair.from) && textOf(other.at(-1)!) === words) return from
  }
  return undefined
}

type Shown = {
  readonly staged: Staged
  readonly reads: ReadonlyMap<string, Read>
  readonly into?: { readonly pair: Pair; readonly stays: Stays }
}

const framing = { rests: 0.5, words: 0.035 } as const

export const smallestIn = (reads: ReadonlyMap<string, Read>) =>
  Math.min(1, ...[...reads.values()].flatMap(({ seconds, wide }) => (seconds >= framing.rests ? [wide] : [])))

export function shortsIn(film: readonly (Shown | undefined)[], tall: number) {
  type Line = { -readonly [Key in keyof Read]: Read[Key] } & { longest: number; shot: number; layer: string }
  const shorts: Short[][] = film.map(() => [])
  const framed: Framed[][] = film.map(() => [])
  const lines: Line[] = []
  let before = new Map<string, Line>()
  for (const [shot, each] of film.entries()) {
    const here = new Map<string, Line>()
    for (const [layer, read] of each?.reads ?? []) {
      const { seconds } = read
      const from = each!.into && goesOnFrom(each!.staged, layer, each!.into.pair, each!.into.stays)
      const known = from === undefined ? undefined : before.get(from)
      const line = known ?? { ...read, longest: -1, shot, layer }
      if (line.longest < 0) lines.push(line)
      if (seconds > line.longest) Object.assign(line, { longest: seconds, shot, layer })
      if (known !== undefined) {
        for (const key of ["seconds", "outside", "clear"] as const) line[key] += read[key]
        for (const key of ["high", "wide"] as const) line[key] = Math.max(line[key], read[key])
        line.under ??= read.under
        line.cutAt ??= read.cutAt
      }
      here.set(layer, line)
    }
    before = here
  }
  for (const { words, seconds, outside, high, wide, clear, under, cutAt = 0, shot, layer } of lines) {
    const needs = reading.start + words * reading.each
    if (words >= reading.words && high >= reading.letter && seconds < needs)
      shorts[shot]!.push({ layer, seconds, needs, ...(seconds + outside >= needs && { outside }) })
    const why =
      forPhones(tall) && outside >= framing.rests && seconds === 0
        ? "cut"
        : forPhones(tall) && wide > 0 && wide < tiny
          ? "tiny"
          : wide >= framing.words && seconds >= framing.rests && clear < Math.min(needs, seconds / 2)
            ? under?.side
            : undefined
    if (why !== undefined)
      framed[shot]!.push({ layer, why, beat: why === "cut" ? cutAt : (under?.beat ?? 0), high: wide })
  }
  return { shorts, framed }
}
