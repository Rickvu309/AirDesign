import { wrapRotation } from "../model/index.js"
import { sameValue } from "../model/index.js"
import type { Doom, Write } from "../model/index.js"
import { parentOf, propOf, zeroBox } from "../model/index.js"
import type { Geometry } from "../model/index.js"
import type { NodeId, Rev } from "../model/index.js"
import { landingsOf, replanted } from "./replant.js"
import type { Box } from "../model/index.js"

const movesIn = (writes: readonly Write[]) =>
  new Map(
    writes.flatMap((each) =>
      each.prop === "parent" && each.value !== null ? [[each.node, (each.value as { readonly id: NodeId }).id]] : [],
    ),
  )

const writing = (writes: readonly Write[], prop: Write["prop"]) =>
  new Set(writes.flatMap((each) => (each.prop === prop ? [each.node] : [])))

function shows(now: Doom, node: NodeId): boolean {
  let parent = parentOf(now.nodes.get(node))
  for (let hops = 0; parent != null && hops <= now.nodes.size; hops += 1) parent = parentOf(now.nodes.get(parent.id))
  return parent === undefined
}

function landingMoves(now: Doom, moves: ReadonlyMap<NodeId, NodeId>): ReadonlySet<NodeId> {
  const lands = new Set<NodeId>()
  const stays = new Set<NodeId>()
  const judge = (node: NodeId, into: NodeId): boolean | undefined => {
    const hidden = !shows(now, node)
    let at = into
    for (let hops = 0; hops <= now.nodes.size; hops += 1) {
      if (at === node) return false
      if (moves.has(at) && !lands.has(at) && !stays.has(at)) return undefined
      const parent = lands.has(at) ? { id: moves.get(at)! } : parentOf(now.nodes.get(at))
      if (parent === null) return hidden && (at !== into || parentOf(now.nodes.get(node)) === null)
      if (parent === undefined) return true
      at = parent.id
    }
    return false
  }
  let open = [...moves.keys()]
  while (open.length > 0) {
    const waiting = open.filter((node) => {
      const landed = judge(node, moves.get(node)!)
      if (landed === true) lands.add(node)
      if (landed === false) stays.add(node)
      return landed === undefined
    })
    if (waiting.length === open.length) break
    open = waiting
  }
  return lands
}

export function heldFrames(
  now: Doom,
  writes: readonly Write[],
  moves: ReadonlyMap<NodeId, NodeId>,
  lands: ReadonlySet<NodeId>,
  since: Rev,
): ReadonlySet<NodeId> {
  const written = writing(writes, "parent")
  const stays = (node: NodeId) =>
    written.has(node) ? moves.has(node) && !lands.has(node) : (now.revs.get(node)?.get("parent") ?? 0) > since
  const under = (frame: NodeId) => [
    ...(now.children.get(frame) ?? []).filter((node) => !lands.has(node)),
    ...[...lands].filter((node) => moves.get(node) === frame),
  ]
  const holds = (frame: NodeId) => {
    const seen = new Set<NodeId>()
    const open = under(frame)
    for (let node = open.pop(); node !== undefined; node = open.pop()) {
      if (seen.has(node)) continue
      if (stays(node)) return true
      seen.add(node)
      open.push(...under(node))
    }
    return false
  }
  return new Set(
    writes.flatMap((each) => (each.prop === "parent" && each.value === null && holds(each.node) ? [each.node] : [])),
  )
}

type Step = { readonly before?: LayerPositions | Doom | undefined; readonly writes: readonly Write[] }

export type LayerPositions = {
  readonly parent: (node: NodeId) => NodeId | undefined
  readonly rotation: (node: NodeId) => number
}

const framesIn = (doom: Doom): LayerPositions => ({
  parent: (node) => parentOf(doom.nodes.get(node))?.id,
  rotation: (node) => propOf(doom.nodes.get(node), "box")?.rotation ?? 0,
})

function framesAfter(writes: readonly Write[], under: LayerPositions): LayerPositions {
  const last = new Map(writes.map((each) => [`${each.node}/${each.prop}`, each.value]))
  return {
    parent: (node) =>
      (last.get(`${node}/parent`) as { readonly id: NodeId } | null | undefined)?.id ?? under.parent(node),
    rotation: (node) =>
      last.has(`${node}/box`) ? ((last.get(`${node}/box`) as Box | null) ?? zeroBox).rotation : under.rotation(node),
  }
}

function turnOnSlide({ parent, rotation }: LayerPositions, node: NodeId | undefined, most: number): number {
  let turn = 0
  for (let at = node, hops = 0; at !== undefined && hops <= most; hops += 1) {
    turn += rotation(at)
    at = parent(at)
  }
  return turn
}

const nowhere: LayerPositions = { parent: () => undefined, rotation: () => 0 }

function turnsLeftInPlace(
  now: Doom,
  undo: readonly Write[],
  inPlace: (node: NodeId) => boolean,
  step: Step | undefined,
): (node: NodeId) => number {
  const here = framesIn(now)
  if (step?.before === undefined) return here.rotation
  const most = now.nodes.size + step.writes.length
  const before = "nodes" in step.before ? framesIn(step.before) : step.before
  const left = framesAfter(step.writes, before)
  const putBack = framesAfter(undo, nowhere)
  const shown: LayerPositions = { parent: (node) => here.parent(node) ?? putBack.parent(node), rotation: here.rotation }
  const written = framesAfter(undo, here)
  const turns = new Map<NodeId, number>()
  const landed: LayerPositions = { parent: written.parent, rotation: (node) => turnOf(node) }
  const turnOf = (node: NodeId): number => {
    const settled = turns.get(node)
    if (settled !== undefined) return settled
    turns.set(node, written.rotation(node))
    if (!inPlace(node)) return written.rotation(node)
    const own = turnOnSlide(left, node, most) - turnOnSlide(before, node, most)
    const turn = wrapRotation(turnOnSlide(shown, node, most) - own - turnOnSlide(landed, here.parent(node), most))
    const kept = turn === wrapRotation(here.rotation(node)) ? here.rotation(node) : turn
    turns.set(node, kept)
    return kept
  }
  return turnOf
}

function boxLeftInPlace(now: Doom, write: Write, rotation: number): Write | undefined {
  const here = propOf(now.nodes.get(write.node), "box") ?? zeroBox
  const value = { ...((write.value as Box | null) ?? zeroBox), x: here.x, y: here.y, rotation }
  return sameValue(value, here) ? undefined : { ...write, value }
}

function lineLeftInPlace(now: Doom, write: Write): Write | undefined {
  const here = propOf(now.nodes.get(write.node), "geometry")
  const was = write.value as Geometry | null
  if (here?.kind !== "line" || was?.kind !== "line") return write
  const value = { ...was, start: here.start, end: here.end }
  return sameValue(value, here) ? undefined : { ...write, value }
}

const placesLayer = (write: Write) =>
  write.prop === "box" || (write.prop === "geometry" && (write.value as { kind?: string } | null)?.kind === "line")

type MeasuredIn = ReadonlyMap<NodeId, NodeId | null>

function strayedFrom(now: Doom, node: NodeId, measuredIn: MeasuredIn, since: Rev): boolean {
  const here = parentOf(now.nodes.get(node))?.id ?? null
  if (measuredIn.has(node)) return measuredIn.get(node) !== here
  return (now.revs.get(node)?.get("parent") ?? 0) > since
}

export function onStandingLayers(
  now: Doom,
  writes: readonly Write[],
  since: Rev,
  began: Rev,
  measuredIn: MeasuredIn,
  step?: Step,
): readonly Write[] {
  const moves = movesIn(writes)
  const wroteParent = writing(writes, "parent")
  const lands = landingMoves(now, moves)
  const held = heldFrames(now, writes, moves, lands, since)
  const placed = (node: NodeId) =>
    !lands.has(node) && (moves.has(node) || (!wroteParent.has(node) && strayedFrom(now, node, measuredIn, since)))
  const wrote = step?.writes ?? writes
  const wroteData = writing(wrote, "origin")
  const made = writing(wrote, "type")
  const inDeletedData = (node: NodeId): boolean => {
    let at = node
    for (let hops = 0; hops <= now.nodes.size; hops += 1) {
      const layer = now.nodes.get(at)
      const over = lands.has(at) ? moves.get(at) : parentOf(layer)?.id
      if (over === undefined)
        return wroteData.has(at) && !made.has(at) && parentOf(layer) === null && propOf(layer, "origin") !== undefined
      at = over
    }
    return false
  }
  const standing = writes.filter((each) => {
    if (inDeletedData(each.node)) return false
    if (each.prop === "parent") return each.value === null ? !held.has(each.node) : lands.has(each.node)
    return lands.has(each.node) || parentOf(now.nodes.get(each.node)) !== null
  })
  const turned = new Set(standing.flatMap((each) => (each.prop === "box" && placed(each.node) ? [each.node] : [])))
  const turnOf = turnsLeftInPlace(now, standing, (node) => turned.has(node), step)
  const kept = standing.flatMap((each) => {
    if (each.prop === "parent" || !placed(each.node)) return [each]
    if (each.prop === "box") return boxLeftInPlace(now, each, turnOf(each.node)) ?? []
    if (each.prop === "geometry") return lineLeftInPlace(now, each) ?? []
    return [each]
  })
  const boxed = new Set(kept.filter(placesLayer).map((each) => each.node))
  const landings = landingsOf(kept)
  const replants = [...lands].flatMap((node) => {
    const into = moves.get(node)!
    if (boxed.has(node) || parentOf(now.nodes.get(node))?.id === into) return []
    const write = replanted(now, node, into, landings)
    const base = write === undefined ? undefined : now.revs.get(node)?.get(write.prop)
    return write === undefined || base === undefined || base <= began ? [] : [{ ...write, base }]
  })
  return [...kept, ...replants]
}
