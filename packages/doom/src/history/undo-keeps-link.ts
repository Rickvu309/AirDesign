import type { Doom, NodeId, Rev, Write, WriteKey } from "../model/index.js"
import {
  descendantsOf,
  detachingWrites,
  isHandWriteKey,
  isLive,
  keptByHand,
  propOf,
  sameValue,
  unmarkedHandEdit,
} from "../model/index.js"

const bindings: ReadonlySet<WriteKey> = new Set(["origin", "bound"])

export type LinkedBefore = {
  readonly origin: (root: NodeId) => unknown
  readonly inside: (root: NodeId) => readonly NodeId[]
  readonly wrote: ReadonlyMap<NodeId, unknown>
  readonly changed: (node: NodeId, key: WriteKey) => boolean
  readonly since: Rev
  readonly mine: (at: Rev) => boolean
}

export function dataSince(fold: Doom, root: NodeId, was: LinkedBefore): boolean {
  const at = fold.revs.get(root)?.get("origin")
  const left = was.wrote.has(root) ? was.wrote.get(root) : was.origin(root)
  return at !== undefined && at > was.since && !sameValue(propOf(fold.nodes.get(root), "origin"), left)
}

function changedSince(fold: Doom, root: NodeId, was: LinkedBefore): boolean {
  const nodes = new Set([root, ...descendantsOf(fold, root).map((node) => node.id), ...was.inside(root)])
  const data = fold.revs.get(root)?.get("origin")
  if (data !== undefined && !was.mine(data) && dataSince(fold, root, was)) return true
  return [...nodes].some((node) =>
    [...(fold.revs.get(node) ?? [])].some(
      ([key, at]) =>
        at > was.since &&
        !was.mine(at) &&
        !bindings.has(key) &&
        (!keptByHand(key, node === root) || unmarkedHandEdit(fold.nodes.get(node), key)) &&
        !(node === root && key === "parent") &&
        !isHandWriteKey(key) &&
        was.changed(node, key),
    ),
  )
}

export function keepsLink(fold: Doom, writes: readonly Write[], was: LinkedBefore): readonly Write[] {
  const relinked = new Set(writes.flatMap((write) => (write.prop === "origin" ? [write.node] : [])))
  const detaching = detachingWrites(
    fold,
    writes.filter((write) => write.prop !== "bound"),
  ).map((write) => write.node)
  const owned = (root: NodeId) => {
    const at = fold.revs.get(root)?.get("origin")
    return at !== undefined && was.mine(at)
  }
  const skipped = [...was.wrote]
    .filter(
      ([root, value]) =>
        !relinked.has(root) &&
        isLive(fold.nodes.get(root)) &&
        (owned(root) || value !== null) &&
        sameValue(propOf(fold.nodes.get(root), "origin") ?? null, value ?? null),
    )
    .map(([root]) => root)
  return [...new Set([...detaching, ...skipped])].flatMap((root) => {
    const origin = was.origin(root)
    if (origin === undefined || origin === null || changedSince(fold, root, was)) return []
    const at = fold.revs.get(root)?.get("origin")
    return [{ node: root, prop: "origin", value: origin, ...(at === undefined ? {} : { base: at }) }]
  })
}
