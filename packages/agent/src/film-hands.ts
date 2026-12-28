import * as doom from "@airdesign/doom"

import { motionOf } from "./film-marks.js"
import { writeMotion } from "./film-moves.js"
import { named } from "./layer-words.js"
import type { OperationContext } from "./operation.js"

const handNames = /\b(?:pointer|cursor|mouse|hand|finger)\b/iu

const posesOf = ({ from, to, steps = [] }: doom.Move) => [from, to, ...steps].filter((pose) => pose !== undefined)
const highest = (moves: readonly doom.Move[]) => Math.max(0, ...moves.flatMap(posesOf).map((pose) => pose.lift ?? 0))

function isHand(view: doom.Doom, id: doom.NodeId): boolean {
  const node = view.nodes.get(id)
  if (node === undefined || doom.propOf(node, "text") !== undefined) return false
  const presses = motionOf(view, id).moves.some(
    (move) => move.press === true || posesOf(move).some((pose) => pose.on !== undefined),
  )
  return presses || handNames.test(doom.propOf(node, "name") ?? "")
}

function raisedTo(lift: number, { moves, ...motion }: doom.Motion): doom.Motion {
  const higher = (pose: doom.Move["from"]) => (pose?.lift === undefined || pose.lift >= lift ? pose : { ...pose, lift })
  const kept = moves.map(({ from, to, steps, ...move }) => ({
    ...move,
    ...(from && { from: higher(from)! }),
    ...(to && { to: higher(to)! }),
    ...(steps && { steps: steps.map((step) => ({ ...step, ...higher(step) })) }),
  }))
  if (highest(moves) > 0) return { ...motion, moves: kept as readonly doom.Move[] }
  const id = Math.max(0, ...moves.map((move) => move.id)) + 1
  return { ...motion, moves: [...moves, { id, at: 0, for: 0, feel: "cut", to: { lift } }] }
}

export async function handsOnTop(at: OperationContext, layers: readonly doom.NodeId[]): Promise<void> {
  if (at.entered()) return
  const raised = new Map<doom.NodeId, number>()
  for (const layer of layers) {
    const lift = highest(motionOf(at.view, layer).moves)
    const holder = doom.parentOf(at.view.nodes.get(layer)!)?.id
    if (lift === 0 || holder === undefined || isHand(at.view, layer)) continue
    const beside = doom.childrenOf(at.view, holder).map(({ id }) => id)
    for (const hand of beside.slice(beside.indexOf(layer) + 1))
      if (isHand(at.view, hand) && highest(motionOf(at.view, hand).moves) <= lift)
        raised.set(hand, Math.max(lift + 1, raised.get(hand) ?? 0))
  }
  if (raised.size === 0) return
  await writeMotion(
    at,
    [...raised].map(([hand, lift]) => [hand, raisedTo(lift, motionOf(at.view, hand))] as const),
  )
  const hands = [...raised.keys()]
  at.noted((view) =>
    hands.map((hand) => `${named(view, hand)} rises with what it holds, so nothing that is lifted covers it.`),
  )
}
