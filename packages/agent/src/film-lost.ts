import * as doom from "@airdesign/doom"
import { say, type Said } from "@airdesign/taste"

import { named } from "./layer-words.js"

type Waiting = { readonly layer: doom.NodeId; readonly move: number }

const marks = ["with", "after", "before"] as const

function shownIn(view: doom.Doom, parent: doom.NodeId): readonly doom.NodeId[] {
  const shown = doom.childrenOf(view, parent).filter((node) => doom.propOf(node, "hidden") !== true)
  return shown.flatMap(({ id }) => [id, ...shownIn(view, id)])
}

export function lostIn(view: doom.Doom, slide: doom.NodeId, before: doom.NodeId | undefined): readonly Said[] {
  const layersOf = (shot: doom.NodeId | undefined): ReadonlySet<doom.NodeId> =>
    new Set(shot === undefined ? [] : shownIn(view, shot))
  const [here, earlier] = [layersOf(slide), layersOf(before)]
  const within = new Set(doom.descendantsOf(view, slide).map(({ id }) => id))
  const movesOf = (id: doom.NodeId) => doom.propOf(view.nodes.get(id), "motion")?.moves ?? []
  const waits = ({ layer, move }: Waiting): readonly Waiting[] =>
    marks.flatMap((name) => {
      const mark = movesOf(layer).find(({ id }) => id === move)?.[name]
      if (mark === undefined) return []
      const own = movesOf(mark.layer).filter(({ id }) => mark.move === undefined || id === mark.move)
      return own.flatMap(({ id }) =>
        mark.move === undefined && mark.layer === layer && id >= move ? [] : [{ layer: mark.layer, move: id }],
      )
    })
  const circles = (first: Waiting) => {
    const seen = new Set<string>()
    for (const open = [...waits(first)]; open.length > 0;) {
      const one = open.pop()!
      const key = `${one.layer} ${String(one.move)}`
      if (one.layer === first.layer && one.move === first.move) return true
      if (!seen.has(key)) open.push(...waits(one))
      seen.add(key)
    }
    return false
  }
  const absent = (mark: { readonly layer: doom.NodeId; readonly move?: number | undefined }) => {
    const theirs = within.has(mark.layer) ? movesOf(mark.layer) : []
    return mark.move === undefined ? theirs.length === 0 : !theirs.some(({ id }) => id === mark.move)
  }
  const misses = (one: Pick<doom.Move, (typeof marks)[number]>) => marks.flatMap((name) => one[name] ?? []).some(absent)
  const waited = (open: readonly Waiting[], met = new Map<string, Waiting>()): readonly Waiting[] => {
    const fresh = open.filter(({ layer, move }) => !met.has(`${layer} ${String(move)}`))
    for (const one of fresh) met.set(`${one.layer} ${String(one.move)}`, one)
    return fresh.length === 0 ? [...met.values()] : waited(fresh.flatMap(waits), met)
  }
  const found: Said[] = []
  const moving = [...here].flatMap((layer) => movesOf(layer).map(({ id }) => ({ layer, move: id })))
  for (const { layer, move } of waited(moving))
    if (!here.has(layer) && misses(movesOf(layer).find(({ id }) => id === move)!))
      found.push(
        say`${named(view, layer)}, which is hidden, waits for a move that is gone, so what waits for it plays too soon. Say again when move ${move} starts.`,
      )
  for (const layer of here)
    for (const move of movesOf(layer)) {
      const lost = (words: Said) => found.push(say`Move ${move.id} of ${named(view, layer)} ${words}`)
      if (misses(move))
        lost(say`waits for a move that this shot does not show, so it plays at beat 0. Say again when it starts.`)
      else if (circles({ layer, move: move.id }))
        lost(say`waits for itself through other moves, so it plays at beat 0. Give one of them a beat.`)
      const poses = [move.from, move.to, ...(move.steps ?? [])]
      const goes = [move.near, ...poses.map((pose) => pose?.on), ...poses.slice(1).map((pose) => pose?.as)]
      const from = move.from?.as
      if (
        goes.some((id) => id !== undefined && !here.has(id)) ||
        (from !== undefined && !here.has(from) && !earlier.has(from))
      )
        lost(say`goes to or comes from a layer that is gone or hidden. Name one that is there.`)
    }
  const { camera = [], sounds = [], join, ground } = doom.propOf(view.nodes.get(slide), "timing") ?? {}
  if (camera.some(({ see = [], also = [] }) => [see, ...also].flat().some((id) => !here.has(id))))
    found.push(say`The camera looks at a layer that is gone or hidden. Send camera again.`)
  if (camera.some(misses))
    found.push(say`The camera waits for a move that this shot does not show, so it plays at beat 0. Send camera again.`)
  for (const [index, one] of sounds.entries())
    if (misses(one) || marks.some((name) => one[name] !== undefined && !here.has(one[name].layer)))
      found.push(say`sounds.${index} follows a move that this shot does not show, so it is silent. Send sounds again.`)
  for (const { layer, after } of ground?.turns ?? []) {
    if (after !== undefined && absent(after))
      found.push(
        say`A turn of the ground waits for a move that this shot does not show, so it starts at beat 0. Send ground again.`,
      )
    if (layer !== undefined && !here.has(layer))
      found.push(say`The ground turns out of a layer that is gone or hidden. Send ground again.`)
  }
  if (join?.layer !== undefined && !here.has(join.layer) && !earlier.has(join.layer))
    found.push(say`The join uses a layer that is gone or hidden.`)
  return found
}
