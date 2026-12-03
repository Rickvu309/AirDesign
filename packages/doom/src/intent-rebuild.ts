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
import type { Text } from "./text.js"

type Tree = { readonly doom: Doom; readonly root: Node; readonly keys: ReadonlyMap<string, Node> }
type Pair = { readonly current: Node | undefined; readonly base: Node | undefined; readonly next: Node }
type KeyMatch = { readonly current: Node; readonly base: Node }
type Box = Props["box"]

const unmerged: ReadonlySet<string> = new Set(["id", "rev", "type", "parent"])

const nameOf = (node: Node) => propOf(node, "name")

const matchingLayer = (nodes: readonly Node[], like: Node) =>
  nodes.find((node) => node.type === like.type && nameOf(node) === nameOf(like))

function namedOnce(doom: Doom, root: Node): ReadonlyMap<string, Node> {
  const seen = new Map<string, Node | null>()
  const walk = (node: Node): void => {
    for (const child of childrenOf(doom, node.id)) {
      const name = nameOf(child)
      if (name !== undefined) seen.set(name, seen.has(name) ? null : child)
      walk(child)
    }
  }
  walk(root)
  return new Map([...seen].flatMap(([name, node]) => (node === null ? [] : [[name, node] as const])))
}

function treeOf(draft: Draft, piece: TreeNode, field: "base" | "next"): Tree {
  const grown = grownPiece(draft, piece, field)
  const root = childrenOf(grown.doom, grown.slides[0]!)[0]!
  const keys = new Map<string, Node>()
  const walk = (node: Node, template: TreeNode): void => {
    const children = childrenOf(grown.doom, node.id)
    const names = new Set(children.map(nameOf))
    if (names.has(undefined) || names.size !== children.length)
      stop("shape", undefined, field, "form", { code: "unique-names" })
    children.forEach((child, at) => {
      const part = template.children![at]!
      if (part.key !== undefined) {
        if (keys.has(part.key)) stop("shape", undefined, field, "form", { code: "valid-piece" })
        keys.set(part.key, child)
      }
      walk(child, part)
    })
  }
  walk(root, piece)
  return { doom: grown.doom, root, keys }
}

function keyedMatches(fold: Doom, target: Node, base: Tree, next: Tree): ReadonlyMap<NodeId, KeyMatch> {
  const nextByBase = new Map<NodeId, NodeId>()
  for (const [key, wanted] of next.keys) {
    const was = base.keys.get(key)
    if (was?.type === wanted.type) nextByBase.set(was.id, wanted.id)
  }
  const matches = new Map<NodeId, KeyMatch>()
  const walk = (was: Node, now: Node): void => {
    const wanted = nextByBase.get(was.id)
    if (wanted !== undefined) matches.set(wanted, { current: now, base: was })
    const current = childrenOf(fold, now.id)
    for (const child of childrenOf(base.doom, was.id)) {
      const live = matchingLayer(current, child)
      if (live !== undefined) walk(child, live)
    }
  }
  if (nextByBase.size > 0) walk(base.root, target)
  return matches
}

function labelRenamed(base: unknown, next: unknown): boolean {
  let rename: readonly [string, string] | undefined
  const matches = (was: unknown, wanted: unknown): boolean => {
    if (was === wanted) return true
    if (typeof was === "string" && typeof wanted === "string") {
      rename ??= [was, wanted]
      return rename[0] === was && rename[1] === wanted
    }
    if (
      typeof was !== "object" ||
      was === null ||
      typeof wanted !== "object" ||
      wanted === null ||
      Array.isArray(was) !== Array.isArray(wanted)
    )
      return false
    const fields = Object.entries(was)
    const updated = new Map<string, unknown>(Object.entries(wanted))
    return (
      fields.length === updated.size &&
      fields.every(([key, value]) => updated.has(key) && matches(value, updated.get(key)))
    )
  }
  return matches(base, next) && rename !== undefined
}

function mergedFields<T extends object>(now: T, was: T, wanted: T): T {
  const field = (from: T, key: string) => (from as Readonly<Record<string, unknown>>)[key]
  const keys = new Set([...Object.keys(now), ...Object.keys(wanted)])
  return Object.fromEntries(
    [...keys].flatMap((key) => {
      const value = sameValue(field(now, key), field(was, key)) ? field(wanted, key) : field(now, key)
      return value === undefined ? [] : [[key, value] as const]
    }),
  ) as T
}

const paraAt = (text: Text, at: number) => text.paras[at] ?? text.paras.at(-1)!

function mergedText(now: Text, was: Text, wanted: Text): Text {
  const typed = now.chars !== was.chars || !sameValue(now.spans, was.spans)
  const words = typed ? now : wanted
  const paras = words.paras.map((_, at) => mergedFields(paraAt(now, at), paraAt(was, at), paraAt(wanted, at)))
  return { ...mergedFields(now, was, wanted), chars: words.chars, spans: words.spans, paras }
}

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
  if (now !== undefined && was !== undefined && wanted !== undefined) {
    if (prop === "box") return mergedFields(now as Box, was as Box, wanted as Box)
    if (prop === "text") return mergedText(now as Text, was as Text, wanted as Text)
  }
  return sameValue(now, was) ? wanted : now
}

export function compileRebuild(draft: Draft, intent: Extract<Intent, { op: "rebuild" }>): void {
  const target = living(draft, intent.target, "target")
  if (propOf(target, "origin") === undefined) stop("shape", target.id, "target", "form", { code: "block-root" })
  const base = treeOf(draft, intent.base, "base")
  const next = treeOf(draft, intent.next, "next")
  if (propOf(next.root, "origin") === undefined) stop("shape", undefined, "next", "form", { code: "block-root" })
  const pairs: Pair[] = []
  const ids = new Map<NodeId, NodeId>()
  const kept = new Set<NodeId>()
  const onceNow = namedOnce(draft.doom, target)
  const onceBase = namedOnce(base.doom, base.root)
  const onceNext = namedOnce(next.doom, next.root)
  const matches = keyedMatches(draft.doom, target, base, next)
  const reserved = new Set([...matches.values()].map(({ current }) => current.id))
  const oldOrigin = propOf(base.root, "origin")
  const newOrigin = propOf(next.root, "origin")
  const sameForm = oldOrigin?.block === newOrigin?.block && oldOrigin?.form === newOrigin?.form
  const keepRenamedSlots = sameForm && labelRenamed(oldOrigin?.props, newOrigin?.props)
  const pair = (current: Node | undefined, was: Node | undefined, wanted: Node): void => {
    pairs.push({ current, base: was, next: wanted })
    ids.set(wanted.id, current?.id ?? draft.mint())
    if (current !== undefined) kept.add(current.id)
    const nows = current === undefined ? [] : childrenOf(draft.doom, current.id)
    const bases = was === undefined ? [] : childrenOf(base.doom, was.id)
    const children = childrenOf(next.doom, wanted.id)
    for (const [at, child] of children.entries()) {
      const keyed = matches.get(child.id)
      if (keyed !== undefined) {
        pair(keyed.current, keyed.base, child)
        continue
      }
      const name = nameOf(child)
      const once = name !== undefined && onceNext.has(name) && onceNow.has(name) && onceBase.has(name)
      const now = once ? matchingLayer([onceNow.get(name)!], child) : matchingLayer(nows, child)
      const before = once ? onceBase.get(name) : bases.find((each) => nameOf(each) === name)
      if (now !== undefined && !reserved.has(now.id)) {
        pair(now, before, child)
        continue
      }
      const former =
        keepRenamedSlots && before === undefined && bases.length === children.length ? bases[at] : undefined
      const formerName = former === undefined ? undefined : nameOf(former)
      if (
        former?.type === child.type &&
        formerName !== undefined &&
        !children.some((each) => nameOf(each) === formerName) &&
        !onceNext.has(formerName)
      ) {
        const live = matchingLayer(nows, former)
        if (live !== undefined && !kept.has(live.id) && !reserved.has(live.id)) {
          pair(live, former, child)
          continue
        }
      }
      pair(undefined, undefined, child)
    }
  }
  pair(target, base.root, next.root)
  const dropped = [...kept].flatMap((id) => childrenOf(draft.doom, id).filter((child) => !kept.has(child.id)))
  const writes = draft.writes
  const first = writes.length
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
  if (writes.length > first && sameValue(propOf(target, "origin"), propOf(next.root, "origin"))) {
    const base = seen.revs.get(target.id)?.get("origin")
    writes.push({
      node: target.id,
      prop: "origin",
      value: propOf(next.root, "origin"),
      ...(base === undefined ? {} : { base }),
    })
  }
}
