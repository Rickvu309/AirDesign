import type { Doom, Node, Write } from "../model/index.js"
import { descendantsOf, parentOf, propOf } from "../model/index.js"
import type { NodeId, Rev } from "../model/index.js"
import { readWriteKey } from "../model/index.js"
import { propWrites } from "./doom-tree.js"

export function linkedInserts(writes: readonly Write[]): ReadonlySet<NodeId> {
  const created = new Set(writes.flatMap(({ node, prop }) => (prop === "type" ? [node] : [])))
  const roots = new Set<NodeId>()
  for (const { node, prop, value } of writes) {
    if (prop !== "origin" || !created.has(node)) continue
    if (value === null) roots.delete(node)
    else roots.add(node)
  }
  return roots
}

const freedOnUnlink: ReadonlySet<string> = new Set(["sizing", "bound"])
const unlinkedAt = (now: Doom, id: NodeId) => now.revs.get(id)?.get("origin")

export function changedBlockLayers(now: Doom, roots: ReadonlySet<NodeId>, since: Rev, owned: ReadonlySet<Rev>) {
  const members = new Set<NodeId>()
  const kept = new Set<NodeId>()
  for (const root of roots) {
    if (parentOf(now.nodes.get(root)) == null) continue
    const tree = [root, ...descendantsOf(now, root).map(({ id }) => id)]
    for (const id of tree) {
      members.add(id)
      const peerWrites = [...(now.revs.get(id) ?? [])].filter(([, at]) => at > since && !owned.has(at))
      if (peerWrites.length === 0) continue
      const onlyDetached =
        roots.has(id) &&
        peerWrites.every(([key, at]) => key === "origin" || (freedOnUnlink.has(key) && at === unlinkedAt(now, id))) &&
        propOf(now.nodes.get(id), "origin") === undefined
      if (!onlyDetached) for (const child of descendantsOf(now, id)) kept.add(child.id)
      for (let at: NodeId | undefined = id; at !== undefined; at = parentOf(now.nodes.get(at))?.id) {
        kept.add(at)
        if (at === root) break
      }
    }
  }
  return { members, kept }
}

export function insertedBlock(doom: Doom, root: NodeId): readonly Node[] {
  const node = doom.nodes.get(root)
  const inserted = doom.revs.get(root)?.get("type")
  if (node === undefined || parentOf(node) == null || propOf(node, "origin") === undefined || inserted === undefined)
    return []
  const tree = [node, ...descendantsOf(doom, root)]
  return tree.every(({ id }) => doom.nodes.get(id)?.rev === inserted && doom.revs.get(id)?.get("type") === inserted)
    ? tree
    : []
}

export function keepInsertedRoots(now: Doom, writes: readonly Write[], inserted: (node: NodeId) => boolean) {
  const removed = new Set(
    writes.flatMap(({ node, prop, value }) => (prop === "parent" && value === null && inserted(node) ? [node] : [])),
  )
  const roots = new Set<NodeId>()
  const discarded = new Set<NodeId>()
  for (const root of removed) {
    const tree = insertedBlock(now, root)
    if (tree.length === 0 || tree.some(({ id }) => !removed.has(id))) continue
    roots.add(root)
    for (const { id } of tree) discarded.add(id)
  }
  return writes.flatMap((write): Write[] => {
    if (!discarded.has(write.node)) return [write]
    const parent = parentOf(now.nodes.get(write.node))?.id
    return roots.has(write.node) && write.prop === "parent" && (parent === undefined || !discarded.has(parent))
      ? [{ ...write, blockUndo: "discard" }]
      : []
  })
}

export function restoreInsertedBlock(before: Doom, now: Doom, root: NodeId): readonly Write[] {
  const tree = insertedBlock(before, root)
  if (tree.some(({ id }) => now.nodes.has(id))) return []
  return tree.flatMap<Write>((node) => {
    const { id, type, rev: _rev, ...values } = node
    const props = propWrites(
      id,
      Object.fromEntries(Object.entries(values).filter(([key]) => key !== "parent" && readWriteKey(key) !== undefined)),
    )
    return [
      { node: id, prop: "type", value: type },
      ...props,
      { node: id, prop: "parent", value: parentOf(node), ...(id === root ? { blockUndo: "restore" } : {}) },
    ]
  })
}
