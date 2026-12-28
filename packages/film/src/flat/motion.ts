import type { Hex, Resolved } from "@airdesign/doom"
import { hexOf } from "./hex.js"
import { between, type Between, type Line, usual } from "./line.js"
import { asSeen, evenly, rider, rides, type Scene } from "./riding.js"
import type { FlatShot, Key, Order, Part, Pose, Side, Track } from "./shot.js"

const channels = (color: Hex) => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16))

export function mixed({ from, to, time }: Between<Hex>): Hex {
  const kept = Math.min(1, Math.max(0, time))
  const ends = channels(to)
  return hexOf(channels(from).map((each, at) => each + (ends[at]! - each) * kept))
}

const colours = ["fill", "ink", "stroke", "markFill"] as const
const added = ["x", "y", "rotate", "blur", "lift", "scroll"] as const
const multiplied = ["scale", "scaleX", "scaleY", "opacity", "body", "reveal", "typed"] as const
const replaced = ["w", "h", "radius", "count", "mask", "weight", "mark"] as const
const numbers = [...added, ...multiplied, ...replaced] as const

type Lines = {
  readonly numbers: ReadonlyMap<(typeof numbers)[number], Line<number>>
  readonly colours: ReadonlyMap<(typeof colours)[number], Line<Hex>>
  readonly words: Line<string>
}

function lineOf<Name extends keyof Pose>(keys: readonly Key[], name: Name): Line<Pose[Name]> {
  return keys.flatMap((key) => {
    const value = (key as Partial<Pose>)[name]
    return value === undefined ? [] : [{ at: key.at, value, feel: key.ease ?? usual }]
  })
}

function linesOf(keys: readonly Key[]): Lines {
  const held = <Name extends keyof Pose>(names: readonly Name[]) =>
    names.flatMap((name) => {
      const line = lineOf(keys, name)
      return line.length === 0 ? [] : [[name, line] as const]
    })
  return {
    numbers: new Map(held(numbers) as [(typeof numbers)[number], Line<number>][]),
    colours: new Map(held(colours) as [(typeof colours)[number], Line<Hex>][]),
    words: lineOf(keys, "text"),
  }
}

export type Now = {
  readonly x: number
  readonly y: number
  readonly rotate: number
  readonly blur: number
  readonly lift: number
  readonly scroll: number
  readonly scale: number
  readonly scaleX: number
  readonly scaleY: number
  readonly opacity: number
  readonly body: number
  readonly reveal: number
  readonly typed: number
  readonly caret?: number
  readonly w?: number
  readonly h?: number
  readonly radius?: number
  readonly count?: number
  readonly mask?: number
  readonly weight?: number
  readonly mark?: number
  readonly markFill?: Hex
  readonly fill?: Hex
  readonly ink?: Hex
  readonly stroke?: Hex
  readonly text?: Between<string>
  readonly pivot: readonly [number, number]
  readonly pin: readonly [number, number]
  readonly side: Side
}

const middle = [0.5, 0.5] as const

const left = "before:"
export const leftId = (id: string) => `${left}${id}`
export const overName = "over."
export const isOver = (id: string) => id.startsWith(leftId(overName))
const freed = "free:"
export const freeId = (id: string) => `${freed}${id}`
export const isFreed = (id: string) => id.startsWith(freed)
const copies = /:(?:body|words)$/u
const groups = /^(?:rest|over\.)\d*$/u
export function ownId(id: string) {
  const held = isFreed(id) ? id.slice(freed.length) : id
  if (!held.startsWith(left)) return { layer: held, made: false }
  const layer = held.slice(left.length).replace(copies, "")
  return { layer, made: groups.test(layer) }
}
export const isLeft = (id: string) => id.startsWith(left) || id.startsWith(freeId(left))

export const resting: Now = {
  x: 0,
  y: 0,
  rotate: 0,
  blur: 0,
  lift: 0,
  scroll: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
  body: 1,
  reveal: 1,
  typed: 1,
  pivot: middle,
  pin: middle,
  side: "left",
}

function restedFor(line: Line<number>, beat: number): number | undefined {
  const last = line.findLastIndex(({ at }) => at <= beat)
  if (last < 0) return undefined
  const { value } = line[last]!
  if ((line[last + 1]?.value ?? value) !== value) return 0
  const since = line.slice(0, last).findLastIndex((stop) => stop.value !== value) + 1
  return beat - line[since]!.at
}

type Planned = Lines & { readonly track: Track; readonly delay: number }

function nowOf(tracks: readonly Planned[], beat: number): Now {
  if (tracks.length === 0) return resting
  const now: { -readonly [Name in keyof Now]: Now[Name] } = { ...resting }
  for (const { track, delay, ...lines } of tracks) {
    const at = beat - delay
    for (const [name, line] of lines.numbers) {
      const { from, to, time } = between(line, at)!
      const value = from + (to - from) * time
      if ((added as readonly string[]).includes(name)) now[name] = (now[name] ?? 0) + value
      else if ((multiplied as readonly string[]).includes(name)) now[name] = (now[name] ?? 1) * value
      else now[name] = value
    }
    const typing = track.caret === true ? lines.numbers.get("typed") : undefined
    const rested = typing && restedFor(typing, at)
    if (rested !== undefined) now.caret = rested
    for (const [name, line] of lines.colours) now[name] = mixed(between(line, at)!)
    const words = between(lines.words, at)
    if (words !== undefined) now.text = words
    if (track.pivot !== undefined) now.pivot = track.pivot
    if (track.pin !== undefined) now.pin = track.pin
    if (track.side !== undefined) now.side = track.side
  }
  return now
}

const shuffled = (count: number) => {
  const ranks = Array.from({ length: count }, (_, at) => at)
  return ranks
    .map((at) => ({ at, by: Math.sin((at + 1) * 78.233) * 43758.5453 }))
    .map(({ at, by }) => ({ at, by: by - Math.floor(by) }))
    .toSorted((one, other) => one.by - other.by)
    .reduce<number[]>((into, { at }, rank) => {
      into[at] = rank
      return into
    }, [])
}

export function rankOf(order: Order, at: number, count: number): number {
  const half = (count - 1) / 2
  if (order === "first") return at
  if (order === "last") return count - 1 - at
  if (order === "middle") return Math.abs(at - half)
  if (order === "edges") return half - Math.abs(at - half)
  return shuffled(count)[at] ?? at
}

const delayOf = ({ delays, each = 0, order = "first" }: Track, at: number, count: number) =>
  delays === undefined ? each * rankOf(order, at, count) : (delays[at] ?? delays.at(-1) ?? 0)

export type TypeTrack = {
  readonly by?: Exclude<Part, "child">
  readonly part?: NonNullable<Track["part"]>
  readonly now: (at: number, count: number, beat: number) => Now
}

export type Mover = {
  readonly now: (id: string, beat: number) => Now
  readonly type: (id: string) => readonly TypeTrack[]
  readonly moves: (id: string) => boolean
  readonly eye?: Mover
}

export type Steered = ReadonlyMap<string, (beat: number) => Now>

export function moverOf(shot: Scene & Pick<FlatShot, "motion">, steered?: Steered, sees: Scene = shot): Mover {
  const { layers, motion } = shot
  const whole = new Map<string, Planned[]>()
  const type = new Map<string, TypeTrack[]>()
  const plan = (track: Track, delay = 0): Planned => {
    const lines = linesOf(track.keys)
    if (!rides(track)) return { ...lines, track, delay }
    const numbers = new Map([...lines.numbers].filter(([name]) => name !== "x" && name !== "y"))
    return { ...lines, numbers, track, delay }
  }
  const add = <One>(into: Map<string, One[]>, id: string, one: One) => into.set(id, [...(into.get(id) ?? []), one])
  const visit = ({ id, children }: Resolved) => {
    for (const track of motion[id] ?? []) {
      const { by, part } = track
      if (by === "child") {
        const own = children.filter((child) => isLeft(id) || !isLeft(child.id))
        own.forEach((child, at) => add(whole, child.id, plan(track, delayOf(track, at, own.length))))
      } else if (by === undefined && part === undefined) add(whole, id, plan(track))
      else {
        const planned = plan(track)
        add(type, id, {
          ...(by === undefined ? {} : { by }),
          ...(part === undefined ? {} : { part }),
          now: (at, count, beat) => nowOf([{ ...planned, delay: delayOf(track, at, count) }], beat),
        })
      }
    }
    children.forEach(visit)
  }
  layers.forEach(visit)
  const riding = new Map([...whole].map(([id, tracks]) => [id, tracks.filter(({ track }) => rides(track))] as const))
  const rest = {
    type: (id: string) => type.get(id) ?? [],
    moves: (id: string) => whole.has(id) || type.has(id) || steered?.has(id) === true,
  }
  const placedBy =
    (ridden: () => ReturnType<typeof rider>) =>
    (id: string, beat: number): Now => {
      const led = steered?.get(id)?.(beat)
      if (led !== undefined) return led
      const own = nowOf(whole.get(id) ?? [], beat)
      const tracks = riding.get(id) ?? []
      return tracks.length === 0 ? own : ridden()(id, tracks, own, beat)
    }
  const alone = sees === shot
  const eye: Mover = { ...rest, now: placedBy(() => looked) }
  const mover: Mover = { ...rest, eye, now: placedBy(() => ridden) }
  const known = alone ? mover : moverOf({ motion, ...sees }, steered)
  const looked = rider(sees, alone ? eye : (known.eye ?? known), evenly(sees))
  const watched = alone && steered === undefined ? mover : moverOf({ motion, ...sees })
  const ridden = rider(sees, known, asSeen(sees, watched))
  return mover
}

const wordsOf = ({ typed, caret, count, text }: Now) => ({
  typed,
  ...(caret === undefined ? {} : { caret }),
  ...(count === undefined ? {} : { count }),
  ...(text === undefined ? {} : { text }),
})

export const sayingAt = (mover: Mover, held: number): Mover => ({
  ...mover,
  now: (id, beat) => ({ ...mover.now(id, beat), ...wordsOf(mover.now(id, held)) }),
  type: (id) =>
    mover.type(id).map((track) => ({
      ...track,
      now: (at, count, beat) => ({ ...track.now(at, count, beat), ...wordsOf(track.now(at, count, held)) }),
    })),
})
