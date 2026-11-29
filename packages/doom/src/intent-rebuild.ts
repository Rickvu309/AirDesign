import { fieldValue } from "./bound.js"
import { sameValue } from "./changing-writes.js"
import { remappedValue } from "./copy-writes.js"
import { childrenOf, parentOf, propOf } from "./doom-walk.js"
import type { TreeNode } from "./doom-tree.js"
import type { Doom, Node } from "./doom.js"
import type { NodeId } from "./ids.js"
import { grownPiece } from "./intent-copy.js"
import { type Draft, living, put, stop } from "./intent-draft.js"
import type { Intent } from "./intent-read.js"
import { keptByHand } from "./linked-block.js"
import type { Bound, PropName, Props } from "./props.js"

type Tree = { readonly doom: Doom; readonly root: Node }
type Pair = { readonly current: Node | undefined; readonly base: Node | undefined; readonly next: Node }
type Box = Props["box"]

const unmerged: ReadonlySet<string> = new Set(["id", "rev", "type", "parent"])
const boxKeys = ["x", "y", "w", "h", "rotation", "flipH", "flipV"] as const

const nameOf = (node: Node) => propOf(node, "name")

function namedApart(doom: Doom, node: Node): boolean {
  const children = childrenOf(doom, node.id)
  const names = new Set(children.map(nameOf))
  return !names.has(undefined) && names.size === children.length && children.every((each) => namedApart(doom, each))
}

function treeOf(draft: Draft, piece: TreeNode, field: "base" | "next"): Tree {
  const grown = grownPiece(draft, piece, field)
  const root = childrenOf(grown.doom, grown.slides[0]!)[0]!
  if (!namedApart(grown.doom, root)) stop("shape", undefined, field, "form", { code: "unique-names" })
  return { doom: grown.doom, root }
}

const mergedBox = (now: Box, was: Box, wanted: Box): Box =>
  Object.fromEntries(boxKeys.map((key) => [key, now[key] === was[key] ? wanted[key] : now[key]])) as Box

function mergedBound(pair: Pair, root: boolean, ids: ReadonlyMap<NodeId, NodeId>): Bound | undefined {
  const next = propOf(pair.next, "bound") ?? {}
  const now = propOf(pair.current, "bound") ?? {}
  const was = propOf(pair.base, "bound") ?? {}
  const handSet = (field: string) => {
    const prop = field.split(".")[0] as PropName
    if (!keptByHand(prop, root)) return false
    if (pair.current !== undefined && was[field] !== undefined && now[field] === undefined) return true
    const merged = { [prop]: mergedValue(prop, pair, root, ids) }
    return !sameValue(fieldValue(merged, field), fieldValue(pair.next, field))
  }
  const fields = [...new Set([...Object.keys(next), ...Object.keys(now)])]
  const kept = fields.flatMap((field) => {
    const name = (handSet(field) ? now : next)[field]
    return name === undefined ? [] : [[field, name] as const]
  })
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

function mergedValue(prop: PropName, pair: Pair, root: boolean, ids: ReadonlyMap<NodeId, NodeId>): unknown {
  if (prop === "bound") return mergedBound(pair, root, ids)
  const wanted = remappedValue(prop, propOf(pair.next, prop), ids)
  if (pair.current === undefined || pair.base === undefined || !keptByHand(prop, root)) return wanted
  const now = propOf(pair.current, prop)
  const was = propOf(pair.base, prop)
  if (prop === "box" && now !== undefined && was !== undefined && wanted !== undefined)
    return mergedBox(now as Box, was as Box, wanted as Box)
  return sameValue(now, was) ? wanted : now
}

export function compileRebuild(draft: Draft, intent: Extract<Intent, { op: "rebuild" }>): void {
  const target = living(draft, intent.target, "target")
  if (propOf(target, "origin") === undefined) stop("shape", target.id, "target", "form", { code: "block-root" })
  const base = treeOf(draft, intent.base, "base")
  const next = treeOf(draft, intent.next, "next")
  if (propOf(next.root, "origin") === undefined) stop("shape", undefined, "next", "form", { code: "block-root" })
  const pairs: Pair[] = []
  const dropped: Node[] = []
  const ids = new Map<NodeId, NodeId>()
  const pair = (current: Node | undefined, was: Node | undefined, wanted: Node): void => {
    pairs.push({ current, base: was, next: wanted })
    ids.set(wanted.id, current?.id ?? draft.mint())
    const nows = current === undefined ? [] : childrenOf(draft.doom, current.id)
    const bases = was === undefined ? [] : childrenOf(base.doom, was.id)
    const kept = new Set<NodeId>()
    for (const child of childrenOf(next.doom, wanted.id)) {
      const now = nows.find((each) => nameOf(each) === nameOf(child) && each.type === child.type)
      if (now !== undefined) kept.add(now.id)
      pair(now, now === undefined ? undefined : bases.find((each) => nameOf(each) === nameOf(child)), child)
    }
    dropped.push(...nows.filter((each) => !kept.has(each.id)))
  }
  pair(target, base.root, next.root)
  const writes = draft.writes
  const seen = draft.reading.read ?? draft.doom
  for (const each of pairs) {
    const id = ids.get(each.next.id)!
    const root = each.current === target
    if (each.current === undefined) writes.push({ node: id, prop: "type", value: each.next.type })
    const slot = parentOf(each.next)
    if (!root && slot != null) {
      const value = { id: ids.get(slot.id)!, at: slot.at }
      if (!sameValue(parentOf(each.current), value)) writes.push({ node: id, prop: "parent", value })
    }
    const props = [...new Set([...Object.keys(each.current ?? {}), ...Object.keys(each.next)])].toSorted(
      (a, b) => Number(a === "bound") - Number(b === "bound"),
    )
    for (const prop of props) {
      if (unmerged.has(prop)) continue
      const value = mergedValue(prop as PropName, each, root, ids)
      if (sameValue(propOf(each.current, prop as PropName), value)) continue
      if (prop === "origin") {
        const base = seen.revs.get(id)?.get(prop)
        writes.push({ node: id, prop, value: value ?? null, ...(base === undefined ? {} : { base }) })
      } else put(draft, id, { [prop]: value ?? null })
    }
  }
  for (const node of dropped) writes.push({ node: node.id, prop: "parent", value: null })
}
