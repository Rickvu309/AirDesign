import type { Hex, Resolved } from "@airdesign/doom"
import { hexOf } from "./hex.js"
import { feelAt } from "./feel.js"
import type { CameraKey, Ease, FlatShot, Key, Order, Part, Pose, Side, Sight, Track } from "./shot.js"

type Stop<Value> = { readonly at: number; readonly value: Value; readonly feel: Ease }
type Line<Value> = readonly Stop<Value>[]
type Between<Value> = { readonly from: Value; readonly to: Value; readonly time: number }

const usual: Ease = "soft"

function between<Value>(line: Line<Value>, beat: number): Between<Value> | undefined {
  const after = line.findIndex(({ at }) => at > beat)
  if (after <= 0) {
    const held = after === 0 ? line[0] : line.at(-1)
    return held && { from: held.value, to: held.value, time: 1 }
  }
  const [from, to] = [line[after - 1]!, line[after]!]
  return { from: from.value, to: to.value, time: feelAt(to.feel, (beat - from.at) / (to.at - from.at)) }
}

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
export const isLeft = (id: string) => id.startsWith(left) || id.startsWith(`free:${left}`)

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
}

export type Steered = ReadonlyMap<string, (beat: number) => Now>

export function moverOf({ layers, motion }: Pick<FlatShot, "layers" | "motion">, steered?: Steered): Mover {
  const whole = new Map<string, Planned[]>()
  const type = new Map<string, TypeTrack[]>()
  const plan = (track: Track, delay = 0): Planned => ({ ...linesOf(track.keys), track, delay })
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
  return {
    now: (id, beat) => steered?.get(id)?.(beat) ?? nowOf(whole.get(id) ?? [], beat),
    type: (id) => type.get(id) ?? [],
    moves: (id) => whole.has(id) || type.has(id) || steered?.has(id) === true,
  }
}

const wordsOf = ({ typed, count, text }: Now) => ({
  typed,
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

export function sightAt(camera: readonly CameraKey[], { w, h }: FlatShot["size"], beat: number): Sight {
  const line = camera.map((key) => ({ at: key.at, value: key, feel: key.ease ?? usual }))
  const found = between(line, beat)
  if (found === undefined) return { x: w / 2, y: h / 2, w, rotate: 0 }
  const { from, to, time } = found
  const wide = from.w * (to.w / from.w) ** time
  const near = Math.abs(to.w / from.w - 1) < 1e-4 ? time : (wide - from.w) / (to.w - from.w)
  const turn = from.rotate ?? 0
  return {
    x: from.x + (to.x - from.x) * near,
    y: from.y + (to.y - from.y) * near,
    w: wide,
    rotate: turn + ((to.rotate ?? 0) - turn) * time,
  }
}

export function sightInto(
  { camera, size, depth }: Pick<FlatShot, "camera" | "size" | "depth">,
  id: string | null,
  beat: number,
): Sight {
  const { w, h } = size
  const { x, y, w: wide, rotate } = sightAt(camera, size, beat)
  const nearer = 1 + (id === null ? 0 : (depth?.[id] ?? 0))
  return { x: w / 2 + (x - w / 2) * nearer, y: h / 2 + (y - h / 2) * nearer, w: w * (wide / w) ** nearer, rotate }
}
