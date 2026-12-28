import { type Color, type Hex, type Motion, type Move, type Resolved, sameValue, type Timing } from "@airdesign/doom"
import { type Mover, moverOf } from "../motion.js"
import { type Across, asSeen } from "../riding.js"
import type { CameraKey, Carry, FlatShot, Track } from "../shot.js"
import { cameraOf, type Look, looksOf } from "./camera.js"
import { cuesOf } from "./cues.js"
import { groundOf } from "./ground.js"
import { groupedBy } from "./groups.js"
import { outsOf } from "./out.js"
import { pathsIn, placeOf, type Where, whereIn } from "./stand.js"
import { charsOf } from "./text.js"
import { easeOf, spreadOf, tracksOf } from "./tracks.js"
import { type Fault, type Moves, type Spans, spansOf } from "./when.js"

export type Directed = Pick<FlatShot, "id" | "size" | "ground" | "band"> & {
  readonly layers: readonly Resolved[]
  readonly timing: Timing
  readonly motion: Moves
  readonly unseen?: Moves
  readonly names: Readonly<Record<string, string>>
  readonly color: (color: Color) => Hex
}

export type Press = {
  readonly at: number
  readonly x: number
  readonly y: number
  readonly on: string
  readonly by: string
  readonly move: number
}
export type Plan = {
  readonly shot: FlatShot
  readonly spans: Spans
  readonly looks: readonly Look[]
  readonly presses: readonly Press[]
  readonly faults: readonly Fault[]
  readonly where: Where
}

const passes = 4
const joinBeats = 1
const still = moverOf({ layers: [], motion: {} })

type Pair = Carry["pairs"][number]

function carryOf(
  shot: Directed,
  before: Directed | undefined,
  spans: Spans,
  faults: Fault[],
): { carry?: Carry; motion: Moves } {
  if (before === undefined) return { motion: shot.motion }
  const [theirs, ours] = [pathsIn(before.layers), pathsIn(shot.layers)]
  const long = shot.timing.beats
  const pairs: Pair[] = []
  const motion: Record<string, Motion> = {}
  for (const [layer, own] of Object.entries(shot.motion)) {
    const moves = own.moves.flatMap((move): Move[] => {
      const from = move.from?.as
      if (from === undefined || ours.has(from) || !theirs.has(from) || !ours.has(layer)) return [move]
      const { from: _, ...rest } = move
      const left = move.to === undefined && !move.press ? [] : [rest]
      const at = spans.get(layer)!.get(move.id)!.start
      if (at >= long) return left
      if (pairs.some((pair) => pair.from === from || pair.to === layer))
        faults.push({ why: "twice", layer, move: move.id, names: from })
      else
        pairs.push({ from, to: layer, at, beats: Math.min(move.for ?? joinBeats, long - at), ease: easeOf(move.feel) })
      return left
    })
    motion[layer] = { ...own, moves }
  }
  if (shot.timing.join?.how === "match") {
    const named = (each: Directed, paths: ReturnType<typeof pathsIn>) => groupedBy(paths.keys(), (id) => each.names[id])
    const [old, own] = [named(before, theirs), named(shot, ours)]
    for (const [name, ids] of own) {
      const [from] = old.get(name) ?? []
      const [to] = ids
      if (name === undefined || from === undefined || to === undefined || ids.length > 1) continue
      const within = (paths: typeof theirs, id: string, side: "from" | "to") =>
        paths.get(id)!.some((node) => node.id !== id && pairs.some((pair) => pair[side] === node.id))
      if (old.get(name)!.length > 1 || pairs.some((pair) => pair.from === from || pair.to === to)) continue
      if (!within(theirs, from, "from") && !within(ours, to, "to")) pairs.push({ from, to })
    }
  }
  const { for: beats = joinBeats, feel } = shot.timing.join ?? {}
  return pairs.length === 0
    ? { motion }
    : { carry: { pairs, beats: Math.min(beats, long), ease: easeOf(feel) }, motion }
}

function joinOf({ join }: Timing): Pick<FlatShot, "join"> {
  if (join === undefined || join.how === "match") return {}
  const { how, layer, side, for: beats = joinBeats, feel } = join
  if (beats <= 0) return {}
  const named = { ...(layer === undefined ? {} : { layer }), ...(side === undefined ? {} : { side }) }
  return { join: { how, ...named, beats, ease: easeOf(feel) } }
}

export function planOf(shot: Directed, before?: Directed, closing = false): Plan {
  const faults: Fault[] = []
  const paths = pathsIn(shot.layers)
  const spans = spansOf({ ...shot.unseen, ...shot.motion }, spreadOf(paths), faults)
  const { carry, motion } = carryOf(shot, before, spans, faults)
  const { layers, id, size, ground, timing, band } = shot
  const { beats } = timing
  const depth = Object.fromEntries(
    Object.entries(motion).flatMap(([layer, own]) => (own.depth === undefined ? [] : [[layer, own.depth]])),
  )
  const scene = {
    ...{ id, size, layers, beats, ground },
    ...(Object.keys(depth).length === 0 ? {} : { depth }),
    ...(band === undefined ? {} : { band }),
  }
  const looks = looksOf(timing, spans, faults)
  let [across, where]: [Across, Where] = [asSeen({ layers }, still), whereIn(paths)]
  let [tracks, camera]: [Record<string, readonly Track[]>, readonly CameraKey[]] = [{}, []]
  let [found, unseen]: Fault[][] = [[], []]
  let mover: Mover = still
  for (let pass = 0; pass < passes; pass += 1) {
    found = []
    const next = tracksOf(motion, { paths, spans, color: shot.color, across }, where, found)
    const same = pass > 0 && sameValue(next, tracks)
    tracks = next
    if (same) break
    const flat = moverOf({ ...scene, motion: tracks })
    camera = cameraOf(scene, looks, { paths, motion, spans, mover: flat }, (unseen = []))
    mover = moverOf({ ...scene, motion: tracks, camera })
    across = asSeen({ ...scene, camera }, mover)
    where = whereIn(paths, mover)
  }
  faults.push(...found!, ...unseen!)
  const presses: Press[] = []
  const plays: NonNullable<FlatShot["plays"]> = {}
  for (const [layer, { moves, plays: played }] of Object.entries(motion)) {
    if (played !== undefined) Object.assign(plays, { [layer]: played })
    for (const move of moves) {
      const { start } = spans.get(layer)!.get(move.id)!
      if (start >= beats) faults.push({ why: "late", layer, move: move.id })
      const last = move.steps?.toSorted((one, other) => one.at - other.at).at(-1)
      const lands = start + (last?.at ?? move.for ?? 1)
      if (move.press) {
        const to = last ?? move.to
        const target = to?.on ?? to?.as ?? layer
        const stand = where(target, lands)
        if (stand !== undefined) {
          const { x, y, w, h } = placeOf(stand)
          presses.push({ at: lands, x: x + w / 2, y: y + h / 2, on: target, by: layer, move: move.id })
        }
      }
    }
  }
  const out = outsOf({ paths, motion, spans, where, beats })
  const moving =
    timing.ground === undefined
      ? ground
      : groundOf(timing.ground, { spans, where, presses, color: shot.color, beats }, faults)
  const joins = carry === undefined ? joinOf(timing) : { same: carry }
  const sounds = cuesOf({
    ...{ shot: scene, motion: shot.motion, paths, spans, mover, where, presses, camera, looks, out },
    ...{ carry, join: "join" in joins ? joins.join : undefined, timing, closing },
    before: before && { layers: before.layers, beats: before.timing.beats },
  })
  return {
    shot: {
      ...scene,
      ground: moving,
      motion: tracks,
      ...(Object.keys(plays).length === 0 ? {} : { plays }),
      ...(out.length === 0 ? {} : { out }),
      sounds,
      ...(timing.bed === undefined ? {} : { bed: timing.bed }),
      camera,
      ...joins,
    },
    spans: new Map([...spans].filter(([layer]) => layer in shot.motion)),
    looks,
    presses: presses.toSorted((one, other) => one.at - other.at),
    faults,
    where,
  }
}

export const textOf = (layer: Resolved) => charsOf(layer)
