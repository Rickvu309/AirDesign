import type { Node, NodeId } from "../model/index.js"
import { upFrom } from "../model/index.js"

type Tree = { readonly nodes: ReadonlyMap<NodeId, Node>; readonly children: ReadonlyMap<NodeId, readonly NodeId[]> }
type Kept = Tree & { readonly dropped: ReadonlySet<NodeId>; readonly kept: Set<NodeId> }

export function heldUnder(tree: Tree, top: NodeId, from: NodeId): boolean {
  const found: NodeId[] = []
  let holder: NodeId | undefined = top
  let next = 0
  for (const at of upFrom(tree.nodes, from)) {
    if (at.id === top) return true
    if (holder === undefined) return false
    const child = tree.children.get(holder)?.[next]
    next += 1
    if (child === from) return true
    if (child !== undefined) found.push(child)
    else {
      holder = found.pop()
      next = 0
    }
  }
  return false
}

export function holdsAny(tree: Tree, frame: NodeId, layers: ReadonlySet<NodeId>): boolean {
  for (const layer of layers) if (layer !== frame && heldUnder(tree, frame, layer)) return true
  return false
}

export function underDropped(work: Kept, from: NodeId): boolean {
  const path: NodeId[] = []
  for (const at of upFrom(work.nodes, from)) {
    if (work.kept.has(at.id)) break
    if (work.dropped.has(at.id)) return true
    path.push(at.id)
  }
  for (const id of path) work.kept.add(id)
  return false
}

export function forgetKept(work: Kept, from: NodeId): void {
  const below = work.kept.delete(from) ? [from] : []
  for (let at = below.pop(); at !== undefined; at = below.pop())
    for (const child of work.children.get(at) ?? []) if (work.kept.delete(child)) below.push(child)
}
