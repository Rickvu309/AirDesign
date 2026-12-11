import type { Doom, Write } from "../model/index.js"
import { descendantsOf, isHandWriteKey, keptByHand, parentOf, propOf, rev, unmarkedHandEdit } from "../model/index.js"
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
      ([key, at]) => at > since && !mine(at) && !bindings.has(key) && !isHandWriteKey(key) && detaches(key),
    )
  const lost = (node: NodeId, key: WriteKey) => unmarkedHandEdit(now.nodes.get(node), key)
  if (later(root, (key) => !keptByHand(key, true) || lost(root, key))) return true
  const parent: Parent = (node) => parentOf(now.nodes.get(node))?.id
  return [...now.nodes.keys()].some(
    (node) =>
      node !== root &&
      (within(parent, node, root, now.nodes.size) ||
        (then !== undefined && within(then, node, root, now.nodes.size))) &&
      later(node, (key) => !keptByHand(key, false) || lost(node, key)),
  )
}

const relinks = (fold: Doom, write: Write): boolean =>
  write.prop === "origin" && write.value !== null && propOf(fold.nodes.get(write.node), "origin") === undefined

export const relinkedOver = (now: Doom, write: Write): boolean =>
  write.base !== undefined && relinks(now, write) && detachedSince(now, write.node, write.base, () => false)

export function blockRead(fold: Doom, write: Write, confirmed = fold.rev): Write {
  if (!relinks(fold, write)) return write
  const revs = [write.node, ...descendantsOf(fold, write.node).map((node) => node.id)].flatMap((node) => [
    ...(fold.revs.get(node)?.values() ?? []),
  ])
  const read = Math.max(write.base ?? 0, ...revs.filter((at) => at <= confirmed))
  return read === 0 ? write : { ...write, base: rev(read) }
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
