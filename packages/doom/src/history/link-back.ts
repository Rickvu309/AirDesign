import type { Doom, Write } from "../model/index.js"
import { isHandWriteKey, keptByHand, keptByMark, parentOf } from "../model/index.js"
import type { NodeId, Rev, WriteKey } from "../model/index.js"

type Parent = (node: NodeId) => NodeId | undefined

const bindings: ReadonlySet<WriteKey> = new Set(["origin", "bound"])

function within(parent: Parent, node: NodeId, root: NodeId, most: number): boolean {
  for (let at = parent(node), hops = 0; at !== undefined && hops <= most; at = parent(at), hops += 1)
    if (at === root) return true
  return false
}

function detachedSince(now: Doom, root: NodeId, since: Rev, mine: (at: Rev) => boolean, then?: Parent): boolean {
  const later = (node: NodeId, detaches: (key: WriteKey) => boolean) =>
    [...(now.revs.get(node) ?? [])].some(
      ([key, at]) =>
        at > since &&
        !mine(at) &&
        !bindings.has(key) &&
        !isHandWriteKey(key) &&
        !keptByMark(now.nodes.get(node), key) &&
        detaches(key),
    )
  if (later(root, (key) => !keptByHand(key, true))) return true
  const parent: Parent = (node) => parentOf(now.nodes.get(node))?.id
  return [...now.nodes.keys()].some(
    (node) =>
      node !== root &&
      (within(parent, node, root, now.nodes.size) ||
        (then !== undefined && within(then, node, root, now.nodes.size))) &&
      later(node, (key) => !keptByHand(key, false)),
  )
}

export function linkKeptOff(
  now: Doom,
  writes: readonly Write[],
  since: Rev,
  mine: (at: Rev) => boolean,
  then?: Parent,
): readonly Write[] {
  return writes.filter(
    (write) => write.prop !== "origin" || write.value === null || !detachedSince(now, write.node, since, mine, then),
  )
}
