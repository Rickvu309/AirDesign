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

const cutShort = (name: Name, now: Value | undefined, goal: Value) =>
  typeof now === "number" && typeof goal === "number"
    ? Math.abs(goal - now) > (visible[name] ?? share)
    : !sameValue(now, goal)

export type Rest = Partial<Pose>
const colours: ReadonlySet<string> = new Set(["fill", "ink", "stroke", "markFill"])

export type Lines = {
  readonly now: (name: Name, beat: number) => Value | undefined
  readonly set: (name: Name, at: number, value: Value) => void
  readonly go: (name: Name, from: number, to: number, value: Value, ease: Ease) => boolean
  readonly rest: (name: Name) => Value | undefined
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

  function lineAt(
    name: Name,
    at: number,
  ): { readonly line: Mark[]; readonly broken: boolean; readonly clash: boolean } {
    const line = lines.get(name) ?? []
    const left = line.filter((mark) => mark.at > at + 1e-6)
    const here = now(name, at)
    const clash = left.some((mark) => cutShort(name, here, mark.value))
    const kept = line.filter((mark) => mark.at <= at + 1e-6)
    lines.set(name, kept)
    return { line: kept, broken: left.length > 0, clash }
  }

  function set(name: Name, at: number, value: Value) {
    const { line } = lineAt(name, at)
    line.push({ at, value, ease: "cut" })
  }

  function go(name: Name, from: number, to: number, value: Value, ease: Ease): boolean {
    const current = now(name, from)
    const { line, broken, clash } = lineAt(name, from)
    if (line.at(-1)?.at !== from || line.at(-1)?.value !== current)
      line.push({ at: from, value: current ?? value, ease: broken ? "even" : "cut" })
    line.push({ at: to, value, ease })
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

  return { now, set, go, rest, keys }
}
