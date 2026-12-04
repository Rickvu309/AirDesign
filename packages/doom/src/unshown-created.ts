import type { Node, RevisionKey, Write } from "./doom.js"
import { parentOf, propOf } from "./doom-walk.js"
import type { NodeId, Rev } from "./ids.js"

type Made = {
  readonly nodes: Map<NodeId, Node>
  readonly revs: Map<NodeId, Map<RevisionKey, Rev>>
  readonly children: Map<NodeId, NodeId[]>
  readonly created: ReadonlySet<NodeId>
}

function namedBy(work: Made, writes: readonly Write[]): ReadonlyMap<NodeId, readonly NodeId[]> {
  const named = new Map<NodeId, NodeId[]>()
  const name = (target: NodeId, by: NodeId) => {
    const list = named.get(target) ?? []
    list.push(by)
    named.set(target, list)
  }
  for (const id of new Set(writes.map((each) => each.node))) {
    const node = work.nodes.get(id)
    const line = propOf(node, "geometry")
    if (line?.kind === "line") for (const end of [line.start, line.end]) if ("node" in end) name(end.node, id)
    const link = propOf(node, "link")
    if (link !== undefined) name(link as NodeId, id)
  }
  return named
}

export function dropUnshownCreated(work: Made, writes: readonly Write[]): void {
  const named = namedBy(work, writes)
  for (const root of work.created) {
    if (parentOf(work.nodes.get(root)) !== null) continue
    const tree = [root]
    for (let at = 0; at < tree.length; at += 1) tree.push(...(work.children.get(tree[at]!) ?? []))
    const members = new Set(tree)
    const heldOutside = (id: NodeId) => (named.get(id) ?? []).some((by) => !members.has(by))
    if (tree.some((id) => !work.created.has(id) || heldOutside(id))) continue
    for (const id of tree) {
      work.nodes.delete(id)
      work.revs.delete(id)
      work.children.delete(id)
    }
  }
}
