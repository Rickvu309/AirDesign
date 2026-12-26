import type { Resolved } from "@airdesign/doom"
import { isLeft, type Mover } from "./motion.js"

export function raised(mover: Mover, nodes: readonly Resolved[], beat: number): readonly Resolved[] {
  if (!nodes.some(({ id }) => mover.moves(id))) return nodes
  const heights = new Map<string, number>()
  let last = 0
  for (const { id } of nodes) {
    if (!isLeft(id)) last = mover.now(id, beat).lift
    heights.set(id, last)
  }
  return nodes.toSorted((one, other) => heights.get(one.id)! - heights.get(other.id)!)
}
