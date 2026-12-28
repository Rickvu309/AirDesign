import * as doom from "@airdesign/doom"

import { motionOf } from "./film-marks.js"
import { writeMotion } from "./film-moves.js"
import { named } from "./layer-words.js"
import type { OperationContext } from "./operation.js"

const handNames = /^(?:mouse |hand |the )?(?:pointer|cursor|mouse|hand|finger)(?: \S{1,3})?$|\b(?:pointer|cursor)$/iu
const mostLift = 1_000

const posesOf = ({ from, to, steps = [] }: doom.Move) => [from, to, ...steps].filter((pose) => pose !== undefined)
const highest = (moves: readonly doom.Move[]) => Math.max(0, ...moves.flatMap(posesOf).map((pose) => pose.lift ?? 0))

function holdsOn(view: doom.Doom, hand: doom.NodeId, layer: doom.NodeId): boolean {
  const node = view.nodes.get(hand)
  if (node === undefined || doom.propOf(node, "text") !== undefined) return false
  const { moves, shapes } = motionOf(view, hand)
  if (Object.keys(shapes ?? {}).length > 0) return false
  if (handNames.test((doom.propOf(node, "name") ?? "").trim())) return true
  const held = new Set([layer, ...doom.descendantsOf(view, layer).map(({ id }) => id)])
  return moves.flatMap(posesOf).some((pose) => pose.on !== undefined && held.has(pose.on))
}

function raisedTo(lift: number, { moves, ...motion }: doom.Motion): doom.Motion {
  const higher = <Pose extends { readonly lift?: number }>(pose: Pose): Pose =>
    pose.lift === undefined || pose.lift === 0 || pose.lift >= lift ? pose : { ...pose, lift }
  const kept = moves.map(({ from, to, steps, ...move }) => ({
    ...move,
    ...(from && { from: higher(from) }),
    ...(to && { to: higher(to) }),
    ...(steps && { steps: steps.map(higher) }),
  }))
  if (highest(moves) > 0) return { ...motion, moves: kept }
  const id = Math.max(0, ...moves.map((move) => move.id)) + 1
  return { ...motion, moves: [...moves, { id, at: 0, for: 0, feel: "cut", to: { lift } }] }
}

export async function handsOnTop(at: OperationContext, layers: readonly doom.NodeId[]): Promise<void> {
  if (at.entered()) return
  const raised = new Map<doom.NodeId, number>()
  for (const layer of layers) {
    const lift = highest(motionOf(at.view, layer).moves)
    const holder = doom.parentOf(at.view.nodes.get(layer)!)?.id
    if (lift === 0 || holder === undefined || handNames.test(doom.propOf(at.view.nodes.get(layer), "name") ?? ""))
      continue
    const beside = doom.childrenOf(at.view, holder).map(({ id }) => id)
    for (const hand of beside.slice(beside.indexOf(layer) + 1))
      if (holdsOn(at.view, hand, layer) && highest(motionOf(at.view, hand).moves) <= lift)
        raised.set(hand, Math.max(Math.min(mostLift, lift + 1), raised.get(hand) ?? 0))
  }
  if (raised.size === 0) return
  await writeMotion(
    at,
    [...raised].map(([hand, lift]) => [hand, raisedTo(lift, motionOf(at.view, hand))] as const),
  )
  const hands = [...raised.keys()]
  at.noted((view) => hands.map((hand) => `${named(view, hand)} is lifted too, so that it stays on top.`))
}
