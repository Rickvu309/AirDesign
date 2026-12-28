import type { Resolved } from "@airdesign/doom"
import { isFreed, isLeft, isOver, type Mover } from "./motion.js"

export function raised(mover: Mover, nodes: readonly Resolved[], beat: number): readonly Resolved[] {
  if (!nodes.some(({ id }) => mover.moves(id))) return nodes
  let [height, frame, above, freed] = [0, 0, 0, false]
  const places = nodes.map((node, at) => {
    const { id } = node
    const own = () => mover.now(id, beat).lift
    freed = isFreed(id) || (freed && isLeft(id) && !isOver(id))
    if (freed) {
      if (!isLeft(id)) above = Math.max(0, own())
    } else {
      ;[frame, above] = [at, 0]
      if (!isLeft(id)) height = own()
    }
    return { node, height, frame, above }
  })
  return places
    .toSorted((one, other) => one.height - other.height || one.frame - other.frame || one.above - other.above)
    .map(({ node }) => node)
}
