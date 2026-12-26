import { type Hex, sameValue } from "@airdesign/doom"
import { feelAt } from "../feel.js"
import { mixed } from "../motion.js"
import type { Ease, Key, Pose } from "../shot.js"

type Name = keyof Pose
type Value = number | string
type Mark = { readonly at: number; readonly value: Value; readonly ease?: Ease }

const names = {
  x: 0,
  y: 0,
  rotate: 0,
  blur: 0,
  lift: 0,
  scroll: 0,
  mark: 0,
  mask: 0,
  turnX: 0,
  turnY: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
  reveal: 1,
  typed: 1,
  speed: 1,
} as const satisfies Partial<Record<Name, number>>

const visible: Partial<Record<Name, number>> = {
  x: 24,
  y: 24,
  w: 24,
  h: 24,
  radius: 24,
  scroll: 24,
  rotate: 5,
  weight: 100,
  blur: 4,
  lift: 8,
}
const share = 0.15
const marks = 12

const cutShort = (name: Name, now: Value | undefined, goal: Value) =>
  typeof now === "number" && typeof goal === "number"
    ? Math.abs(goal - now) > (visible[name] ?? share)
    : !sameValue(now, goal)

export type Rest = Partial<Pose>
const colours: ReadonlySet<string> = new Set(["fill", "ink", "stroke", "markFill"])

export type Lines = {
  readonly now: (name: Name, beat: number) => Value | undefined
  readonly set: (name: Name, at: number, value: Value) => void
  readonly put: (name: Name, at: number, value: Value, ease: Ease) => void
  readonly keep: (name: Name, at: number, or?: Value) => boolean
  readonly go: (name: Name, from: number, to: number, value: Value, ease: Ease) => boolean
  readonly rest: (name: Name) => Value | undefined
  readonly since: (name: Name) => number
  readonly keys: () => readonly Key[]
}

export function linesFrom(resting: Rest): Lines {
  const lines = new Map<Name, Mark[]>()
  const rest = (name: Name): Value | undefined => resting[name] ?? (names as Partial<Record<Name, number>>)[name]

  function now(name: Name, beat: number): Value | undefined {
    const line = lines.get(name) ?? []
    const next = line.findIndex(({ at }) => at > beat)
    if (line.length === 0) return rest(name)
    if (next === 0) return line[0]!.value
    if (next === -1) return line.at(-1)!.value
    const [from, to] = [line[next - 1]!, line[next]!]
    const time = feelAt(to.ease ?? "soft", (beat - from.at) / (to.at - from.at))
    if (typeof from.value === "number" && typeof to.value === "number")
      return from.value + (to.value - from.value) * time
    return colours.has(name) ? mixed({ from: from.value as Hex, to: to.value as Hex, time }) : from.value
  }

  function lineAt(name: Name, at: number) {
    const line = lines.get(name) ?? []
    const left = line.filter((mark) => mark.at > at + 1e-6)
    const kept = line.filter((mark) => mark.at <= at + 1e-6)
    return { kept, left }
  }

  function put(name: Name, at: number, value: Value, ease: Ease) {
    const { kept } = lineAt(name, at)
    lines.set(name, [...kept, { at, value, ease }])
  }

  const set = (name: Name, at: number, value: Value) => put(name, at, value, "cut")

  function wayTo(name: Name, at: number, { kept, left }: ReturnType<typeof lineAt>): readonly Mark[] {
    const [last, next] = [kept.at(-1), left[0]]
    if (last === undefined || next === undefined || typeof next.value !== "number" || next.ease === "even") return []
    return Array.from({ length: marks - 1 }, (_, index) => {
      const beat = last.at + ((at - last.at) * (index + 1)) / marks
      return { at: beat, value: now(name, beat)!, ease: "even" }
    })
  }

  function keep(name: Name, at: number, or?: Value): boolean {
    const found = lineAt(name, at)
    const { kept, left } = found
    const here = now(name, at)
    const last = kept.at(-1)
    const stands = last?.at === at && last.value === here
    const way = stands ? [] : wayTo(name, at, found)
    lines.set(name, [
      ...kept,
      ...way,
      ...(stands ? [] : [{ at, value: here ?? or!, ease: left.length > 0 ? ("even" as const) : ("cut" as const) }]),
    ])
    return left.some((mark) => cutShort(name, here, mark.value))
  }

  function go(name: Name, from: number, to: number, value: Value, ease: Ease): boolean {
    const clash = keep(name, from, value)
    lines.get(name)!.push({ at: to, value, ease })
    return clash
  }

  function keys(): readonly Key[] {
    const all: { at: number; ease?: Ease; pose: Record<string, Value> }[] = []
    for (const [name, line] of lines) {
      let last = -1
      for (const { at, ease, value } of line) {
        const same = all.findIndex(
          (key, index) => index > last && key.at === at && sameValue(key.ease, ease) && !(name in key.pose),
        )
        if (same === -1) all.push({ at, ...(ease === undefined ? {} : { ease }), pose: { [name]: value } })
        else all[same]!.pose[name] = value
        last = same === -1 ? all.length - 1 : same
      }
    }
    return all
      .toSorted((one, other) => one.at - other.at)
      .map(({ at, ease, pose }) => ({ at, ...(ease === undefined ? {} : { ease }), ...pose }))
  }

  const since = (name: Name) => lines.get(name)?.at(-1)?.at ?? -1

  return { now, set, put, keep, go, rest, since, keys }
}
