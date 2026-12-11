import type { Doom, Write } from "../model/index.js"
import { cellOf, changedByHand, descendantsOf, parentOf, propOf, rev } from "../model/index.js"
import type { NodeId, Rev } from "../model/index.js"

type Parent = (node: NodeId) => NodeId | undefined

function within(parent: Parent, node: NodeId, root: NodeId, most: number): boolean {
  for (let at = parent(node), hops = 0; at !== undefined && hops <= most; at = parent(at), hops += 1)
    if (at === root) return true
  return false
}

function detachedSince(now: Doom, root: NodeId, since: Rev, mine: (at: Rev) => boolean, then?: Parent): boolean {
  const later = (node: NodeId, isRoot: boolean) =>
    [...(now.revs.get(node) ?? [])].some(
      ([key, at]) => at > since && !mine(at) && changedByHand(cellOf(key), now.nodes.get(node), isRoot),
    )
  if (later(root, true)) return true
  const parent: Parent = (node) => parentOf(now.nodes.get(node))?.id
  return [...now.nodes.keys()].some(
    (node) =>
      node !== root &&
      (within(parent, node, root, now.nodes.size) ||
        (then !== undefined && within(then, node, root, now.nodes.size))) &&
      later(node, false),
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

export function relinkKeptOff(
  now: Doom,
  writes: readonly Write[],
  since: Rev,
  mine: (at: Rev) => boolean,
  then?: Parent,
): readonly Write[] {
  return writes.filter((write) => !relinks(now, write) || !detachedSince(now, write.node, since, mine, then))
}
