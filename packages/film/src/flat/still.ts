import { type Resolved, sameValue } from "@airdesign/doom"
import type { Played } from "./played.js"
import { rides } from "./riding.js"
import type { CameraKey, Ease, Key, MovingGround, Track } from "./shot.js"
import { calmed } from "./sight.js"
import { toggles } from "./type/bars.js"

type Span = readonly [from: number, to: number]

const always: Span = [-Infinity, Infinity]
const longest = 24
const at = (beat: number): Span => [beat, beat]

export function lettersIn({ text }: Resolved, tracks: readonly Track[]): number {
  const runs = (text?.lines ?? []).flatMap((line) =>
    (line.label === undefined ? [] : [line.label.run]).concat(line.runs),
  )
  const own = runs.reduce((sum, run) => sum + Math.max(run.text.length, run.display?.length ?? 0), 0)
  const keys = tracks.flatMap((track) => track.keys)
  const said = Math.max(0, ...keys.map((key) => key.text?.length ?? 0))
  return own + said + (keys.some(({ count }) => count !== undefined) ? longest : 0)
}

type Stop = { readonly at: number; readonly ease?: Ease }

function between<Held extends Stop>(
  stops: readonly Held[],
  same: (one: Held, other: Held) => boolean,
): readonly Span[] {
  const line = stops.toSorted((one, other) => one.at - other.at)
  return line.slice(1).flatMap((stop, before): Span[] => {
    const last = line[before]!
    if (same(last, stop)) return []
    return [stop.ease === "cut" ? at(stop.at) : [last.at, stop.at]]
  })
}

const by =
  <Held extends Stop>(valueOf: (stop: Held) => unknown) =>
  (one: Held, other: Held) =>
    sameValue(valueOf(one), valueOf(other))

const touching = (changes: readonly Span[], from: number, to: number) =>
  changes.some(([begins, ends]) => ends >= from && begins <= to)

function changesOf(track: Track, parts: number, beats: number): readonly Span[] {
  const { keys, each = 0, delays = [], caret } = track
  if (keys.some((key, at) => key.at < (keys[at - 1]?.at ?? key.at))) return [always]
  const late = [0, each * parts, ...delays]
  const [least, last] = [Math.min(...late), Math.max(...late)]
  const names = new Set(keys.flatMap((key) => Object.keys(key) as (keyof Key)[]))
  for (const name of ["at", "ease", "on"] as const) names.delete(name)
  const placed = rides(track)
    ? keys.filter(({ on, x, y }) => on !== undefined || x !== undefined || y !== undefined)
    : []
  const blinksFrom = (from: number) => (caret === true ? Math.ceil((beats - least - from) / toggles) + 1 : 0)
  const changes = [
    ...[...names].flatMap((name) =>
      between(
        keys.filter((key) => key[name] !== undefined),
        by((key) => key[name]),
      ),
    ),
    ...between(
      placed,
      by(({ on, x, y }) => [on, x, y]),
    ),
    ...placed.map((key) => at(key.at)),
    ...keys.flatMap((key) =>
      Array.from({ length: Math.max(0, blinksFrom(key.at)) }, (_, turn) => at(key.at + turn * toggles)),
    ),
  ]
  return changes.map(([from, to]) => [from + least, to + last])
}

const groundChanges = ({ look, turns = [] }: MovingGround): readonly Span[] =>
  look === "plain" ? turns.map((turn) => [turn.at, turn.at + turn.beats]) : [always]

function carryChanges({ own, before }: Played): readonly Span[] {
  if (before === undefined || own.same === undefined) return []
  const { pairs, beats } = own.same
  return [[-Infinity, Math.max(beats, ...pairs.map((pair) => (pair.at ?? 0) + (pair.beats ?? beats)))]]
}

function joinChanges({ own, before, next }: Played): readonly Span[] {
  const into = before === undefined ? undefined : own.join
  const out = next?.join
  return [
    ...(into === undefined ? [] : [[-Infinity, into.beats / 2] as const]),
    ...(out === undefined ? [] : [[(out.lasts ?? own.beats) - out.beats / 2, Infinity] as const]),
  ]
}

function sightChanges(camera: readonly CameraKey[], changes: readonly Span[]): readonly Span[] {
  const same = by<CameraKey>(({ at: _, ease: __, ...sight }) => sight)
  const looksOnce = (key: CameraKey) => "see" in key && key.follow !== true
  return between(camera, (one, other) => same(one, other) && !(looksOnce(one) && touching(changes, one.at, other.at)))
}

export function stillOf(played: Played): (from: number, to: number) => boolean {
  const { layers, motion, camera, out = [], ground, leaving, beats } = played.shot
  const near = camera.some((key) => "see" in key && key.follow === true) ? calmed.beats + calmed.apart : 0
  const movesIn = (nodes: readonly Resolved[], given: readonly Track[] = []): readonly Span[] =>
    nodes.flatMap((node) => {
      const tracks = motion[node.id] ?? []
      const parts = Math.max(node.children.length, lettersIn(node, [...tracks, ...given]))
      const toChildren = tracks.filter((track) => track.by === "child")
      return [...tracks.flatMap((track) => changesOf(track, parts, beats)), ...movesIn(node.children, toChildren)]
    })
  const seen = [...carryChanges(played), ...movesIn(layers)].map(([from, to]): Span => [from - near, to + near])
  const changes = [
    ...seen,
    ...sightChanges(camera, seen),
    ...joinChanges(played),
    ...out.flatMap(({ from, to = from }) => [at(from), at(to)]),
    ...(ground?.kind === "moving" ? groundChanges(ground) : []),
    ...(leaving === undefined ? [] : [[-Infinity, leaving.to] as const]),
  ]
  return (from, to) => !touching(changes, from, to)
}
