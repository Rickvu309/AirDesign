import type { Doom, Node, Write } from "../model/doom.js"
import { onDeck, parentOf, propOf, upFrom, zeroBox } from "../model/doom-walk.js"
import type { End, Geometry } from "../model/geometry.js"
import type { NodeId } from "../model/ids.js"
import { deltaOver } from "../model/delta-map.js"
import { lineRoute } from "../layout/line-ends.js"
import { refuse, type Refusal } from "../model/refusal.js"
import type { Box } from "../model/resolved.js"

type Nodes = ReadonlyMap<NodeId, Node>
type Tree = Pick<Doom, "nodes" | "children">
type Attached = ReadonlyMap<NodeId, readonly NodeId[]>
type Line = Extract<Geometry, { kind: "line" }>

export type LostEnds = {
  readonly line: NodeId
  readonly start: NodeId | null
  readonly end: NodeId | null
}

export const leavingRoots = (before: Nodes, after: Nodes, writes: readonly Write[]): ReadonlySet<NodeId> =>
  new Set(
    writes.flatMap((write) =>
      write.prop === "parent" && onDeck(before, write.node) && !onDeck(after, write.node) ? [write.node] : [],
    ),
  )

function below(tree: Tree, roots: ReadonlySet<NodeId>): readonly NodeId[] {
  const held = new Set(roots)
  for (const id of held) for (const child of tree.children.get(id) ?? []) held.add(child)
  return [...held]
}

const endsOf = (node: Node | undefined): readonly NodeId[] => {
  const line = propOf(node, "geometry")
  if (line?.kind !== "line") return []
  return [line.start, line.end].flatMap((end) => ("node" in end ? [end.node] : []))
}

const attachedTo = new WeakMap<Nodes, Attached>()

function attached(nodes: Nodes): Attached {
  const known = attachedTo.get(nodes)
  if (known !== undefined) return known
  const index = new Map<NodeId, NodeId[]>()
  for (const node of nodes.values())
    for (const shape of endsOf(node)) {
      const lines = index.get(shape)
      if (lines === undefined) index.set(shape, [node.id])
      else if (!lines.includes(node.id)) lines.push(node.id)
    }
  attachedTo.set(nodes, index)
  return index
}

export function carryAttached(from: Nodes, to: Nodes, changed: Iterable<NodeId>): void {
  const was = attachedTo.get(from)
  if (was === undefined) return
  let index: Map<NodeId, readonly NodeId[]> | undefined
  for (const id of changed)
    for (const shape of endsOf(to.get(id))) {
      const lines = (index ?? was).get(shape) ?? []
      if (lines.includes(id)) continue
      index ??= deltaOver(was)
      index.set(shape, [...lines, id])
    }
  attachedTo.set(to, index ?? was)
}

export const returningRoots = (before: Nodes, after: Nodes, writes: readonly Write[]): ReadonlySet<NodeId> =>
  new Set(
    writes.flatMap((write) =>
      write.prop === "parent" && before.has(write.node) && !onDeck(before, write.node) && onDeck(after, write.node)
        ? [write.node]
        : [],
    ),
  )

export function mayHoldLineEnds(before: Tree, writes: readonly Write[]): boolean {
  if (writes.some((write) => write.prop === "geometry")) return true
  const moved = new Set(writes.flatMap((write) => (write.prop === "parent" ? [write.node] : [])))
  if ([...moved].some((id) => propOf(before.nodes.get(id), "geometry")?.kind === "line")) return true
  const index = attached(before.nodes)
  return below(before, moved).some((id) => index.has(id))
}

export function linesBack(before: Nodes, after: Tree, writes: readonly Write[]): readonly NodeId[] {
  const roots = returningRoots(before, after.nodes, writes)
  if (roots.size === 0) return []
  return below(after, roots).filter((id) => propOf(after.nodes.get(id), "geometry")?.kind === "line")
}

export function lostEnds(before: Tree, after: Nodes, writes: readonly Write[]): readonly LostEnds[] {
  const roots = leavingRoots(before.nodes, after, writes)
  if (roots.size === 0) return []
  const index = attached(before.nodes)
  const leaving = new Set(below(before, roots).filter((id) => !onDeck(after, id)))
  const lines = new Set([...leaving].flatMap((id) => index.get(id) ?? []))
  const lost: LostEnds[] = []
  for (const id of lines) {
    const now = propOf(after.get(id), "geometry")
    if (now?.kind !== "line") continue
    const was = propOf(before.nodes.get(id), "geometry")
    if (was?.kind !== "line") continue
    const gone = (before: End, after: End) =>
      "node" in after && "node" in before && after.node === before.node && leaving.has(after.node) ? after.node : null
    const start = gone(was.start, now.start)
    const end = gone(was.end, now.end)
    if (start === null && end === null) continue
    if (onDeck(before.nodes, id) && onDeck(after, id)) lost.push({ line: id, start, end })
  }
  return lost
}

const deadIn = (nodes: Nodes, end: End): end is Extract<End, { node: NodeId }> =>
  "node" in end && !onDeck(nodes, end.node)

export function deadLines(before: Tree, after: Tree, writes: readonly Write[]): readonly NodeId[] {
  const drawn = writes.flatMap((write) => (write.prop === "parent" || write.prop === "geometry" ? [write.node] : []))
  const lost = lostEnds(before, after.nodes, writes).map((each) => each.line)
  return [...new Set([...drawn, ...linesBack(before.nodes, after, writes), ...lost])].filter((id) => {
    const line = propOf(after.nodes.get(id), "geometry")
    return (
      line?.kind === "line" &&
      onDeck(after.nodes, id) &&
      (deadIn(after.nodes, line.start) || deadIn(after.nodes, line.end))
    )
  })
}

function storedBoxes(nodes: Nodes, ids: readonly (NodeId | undefined)[]): ReadonlyMap<NodeId, Box> {
  const boxes = new Map<NodeId, Box>()
  for (const id of ids) {
    if (id === undefined) continue
    for (const at of upFrom(nodes, id)) {
      if (at.type === "slide") break
      boxes.set(at.id, propOf(at, "box") ?? zeroBox)
    }
  }
  return boxes
}

export function freedInFold(before: Doom, after: Doom, writes: readonly Write[]): ReadonlyMap<NodeId, Line> | Refusal {
  const freed = new Map<NodeId, Line>()
  for (const id of deadLines(before, after, writes)) {
    const line = propOf(after.nodes.get(id), "geometry") as Line
    const dead = [line.start, line.end].flatMap((end) => (deadIn(after.nodes, end) ? [end.node] : []))
    if (dead.some((shape) => !after.nodes.has(shape))) return refuse("missing", id, "geometry")
    const parent = parentOf(after.nodes.get(id))?.id
    const stays = onDeck(before.nodes, id) && parentOf(before.nodes.get(id))?.id === parent
    const from = stays ? before : after
    const route = lineRoute(from, storedBoxes(from.nodes, [parent, ...dead]), parent, line, id)
    freed.set(id, {
      ...line,
      start: deadIn(after.nodes, line.start) ? route.from : line.start,
      end: deadIn(after.nodes, line.end) ? route.to : line.end,
    })
  }
  return freed
}
