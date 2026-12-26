import { type Color, type Hex, type Motion, type Resolved, sameValue, type Timing } from "@airdesign/doom"
import { moverOf } from "../motion.js"
import type { Carry, FlatShot, Track } from "../shot.js"
import { cameraOf } from "./camera.js"
import { groupedBy } from "./groups.js"
import { pathsIn, placeOf, type Where, whereIn } from "./stand.js"
import { charsOf } from "./text.js"
import { easeOf, spreadOf, tracksOf } from "./tracks.js"
import { type Fault, type Moves, type Spans, spansOf } from "./when.js"

export type Directed = Pick<FlatShot, "id" | "size" | "ground"> & {
  readonly layers: readonly Resolved[]
  readonly timing: Timing
  readonly motion: Moves
  readonly names: Readonly<Record<string, string>>
  readonly color: (color: Color) => Hex
}

export type Press = {
  readonly at: number
  readonly x: number
  readonly y: number
  readonly on: string
  readonly by: string
}
export type Plan = {
  readonly shot: FlatShot
  readonly spans: Spans
  readonly presses: readonly Press[]
  readonly faults: readonly Fault[]
  readonly where: Where
}

const passes = 4
const joinBeats = 1

function carryOf(shot: Directed, before: Directed | undefined): { carry?: Carry; motion: Moves } {
  if (before === undefined) return { motion: shot.motion }
  const [theirs, ours] = [pathsIn(before.layers), pathsIn(shot.layers)]
  const pairs: (readonly [string, string])[] = []
  let [beats, feel] = [shot.timing.join?.for ?? joinBeats, shot.timing.join?.feel]
  const motion = Object.fromEntries(
    Object.entries(shot.motion).map(([layer, own]): [string, Motion] => [
      layer,
      {
        ...own,
        moves: own.moves.filter((move) => {
          const from = move.from?.as
          if (from === undefined || ours.has(from) || !theirs.has(from)) return true
          pairs.push([from, layer])
          beats = move.for ?? joinBeats
          feel = move.feel
          return false
        }),
      },
    ]),
  )
  if (shot.timing.join?.how === "match") {
    const named = (each: Directed, paths: ReturnType<typeof pathsIn>) => groupedBy(paths.keys(), (id) => each.names[id])
    const [old, own] = [named(before, theirs), named(shot, ours)]
    for (const [name, ids] of own) {
      const [from] = old.get(name) ?? []
      const [to] = ids
      if (name === undefined || from === undefined || to === undefined || ids.length > 1) continue
      const within = (paths: typeof theirs, id: string, side: 0 | 1) =>
        paths.get(id)!.some((node) => node.id !== id && pairs.some((pair) => pair[side] === node.id))
      if (old.get(name)!.length > 1 || pairs.some(([a, b]) => a === from || b === to)) continue
      if (!within(theirs, from, 0) && !within(ours, to, 1)) pairs.push([from, to])
    }
  }
  return pairs.length === 0 ? { motion } : { carry: { pairs, beats, ease: easeOf(feel) }, motion }
}

export function planOf(shot: Directed, before?: Directed): Plan {
  const faults: Fault[] = []
  const paths = pathsIn(shot.layers)
  const { carry, motion } = carryOf(shot, before)
  const spans = spansOf(shot.motion, spreadOf(paths), faults)
  const tools = { paths, spans, color: shot.color }
  let where = whereIn(paths)
  let tracks: Record<string, readonly Track[]> = {}
  let found: Fault[] = []
  for (let pass = 0; pass < passes; pass += 1) {
    found = []
    const next = tracksOf(motion, tools, where, found)
    const same = sameValue(next, tracks)
    tracks = next
    where = whereIn(paths, moverOf({ layers: shot.layers, motion: tracks }))
    if (same) break
  }
  faults.push(...found)
  const { beats } = shot.timing
  const [presses, sounds]: [Press[], { at: number; sound: string }[]] = [[], []]
  const [depth, plays]: [Record<string, number>, NonNullable<FlatShot["plays"]>] = [{}, {}]
  for (const [layer, { moves, depth: deep, plays: played }] of Object.entries(motion)) {
    if (deep !== undefined) depth[layer] = deep
    if (played !== undefined) Object.assign(plays, { [layer]: played })
    for (const move of moves) {
      const { start, end } = spans.get(layer)!.get(move.id)!
      if (start >= beats) faults.push({ why: "late", layer, move: move.id })
      const lands = start + (move.for ?? 1)
      if (move.press === true) {
        const target = move.to?.on ?? move.to?.as ?? layer
        const stand = where(target, lands)
        if (stand !== undefined) {
          const { x, y, w, h } = placeOf(stand)
          presses.push({ at: lands, x: x + w / 2, y: y + h / 2, on: target, by: layer })
        }
      }
      const said = [move.from, move.to, ...(move.steps ?? [])]
      const has = (name: "typed" | "count") => said.some((pose) => pose?.[name] !== undefined)
      const own = move.press === true ? "click" : has("typed") ? "keys" : has("count") ? "tick" : undefined
      const sound = move.sound ?? own
      if (sound !== undefined && sound !== "none" && end > start)
        sounds.push({ at: move.press === true ? lands : start, sound })
    }
  }
  const { layers, id, size, ground } = shot
  return {
    shot: {
      id,
      beats,
      size,
      ground,
      layers,
      motion: tracks,
      ...(Object.keys(depth).length === 0 ? {} : { depth }),
      ...(Object.keys(plays).length === 0 ? {} : { plays }),
      sounds: sounds.toSorted((one, other) => one.at - other.at),
      camera: cameraOf(shot.timing, size, where, faults),
      ...(carry === undefined ? {} : { same: carry }),
    },
    spans,
    presses: presses.toSorted((one, other) => one.at - other.at),
    faults,
    where,
  }
}

export const textOf = (layer: Resolved) => charsOf(layer)
