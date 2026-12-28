import type { Resolved } from "@airdesign/doom"
import { isFreed, isLeft, type Mover } from "./motion.js"

export function raised(mover: Mover, nodes: readonly Resolved[], beat: number): readonly Resolved[] {
  if (!nodes.some(({ id }) => mover.moves(id))) return nodes
  const heights = new Map<string, number>()
  let [frame, last] = [0, 0]
  for (const { id } of nodes) {
    if (isLeft(id)) {
      heights.set(id, last)
      continue
    }
    const { lift } = mover.now(id, beat)
    last = isFreed(id) ? Math.max(frame, lift) : lift
    if (!isFreed(id)) frame = lift
    heights.set(id, last)
  }
  return nodes.toSorted((one, other) => heights.get(one.id)! - heights.get(other.id)!)
}
