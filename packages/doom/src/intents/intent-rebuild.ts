import { fieldValue } from "../bound.js"
import { deckOf } from "../deck-of.js"
import { sameValue } from "../changing-writes.js"
import { remappedValue } from "../history/copy-writes.js"
import { childrenOf, parentOf, propOf } from "../doom-walk.js"
import type { TreeNode } from "../history/doom-tree.js"
import type { Doom, Node } from "../doom.js"
import type { NodeId } from "../ids.js"
import { grownPiece } from "./intent-copy.js"
import { type Draft, living, put, stop } from "./intent-draft.js"
import type { Intent } from "./intent-read.js"
import { labelRenamed, renamedBy } from "../history/rebuild-renames.js"
import { keptByHand } from "../linked-block.js"
import type { Bound, PropName, Props } from "../props.js"
import type { Text } from "../text.js"
import { type Variables, boundValue } from "../variables.js"

type Tree = { readonly doom: Doom; readonly root: Node; readonly keys: ReadonlyMap<string, Node> }
type Pair = {
  readonly current: Node | undefined
  readonly base: Node | undefined
  readonly next: Node
  readonly set: ReadonlySet<string>
  readonly follows: (node: Node | undefined, field: string, name: string) => boolean
}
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

type Keep = (now: unknown, was: unknown, wanted: unknown) => boolean

const untouched: Keep = (now, was, wanted) => !sameValue(now, was) && sameValue(was, wanted)
const changed: Keep = (now, was) => !sameValue(now, was)

function mergedFields<T extends object>(now: T, was: T, wanted: T, keep: Keep): T {
  const field = (from: T, key: string) => (from as Readonly<Record<string, unknown>>)[key]
  const keys = new Set([...Object.keys(now), ...Object.keys(wanted)])
  return Object.fromEntries(
    [...keys].flatMap((key) => {
      const value = keep(field(now, key), field(was, key), field(wanted, key)) ? field(now, key) : field(wanted, key)
      return value === undefined ? [] : [[key, value] as const]
    }),
  ) as T
}

const plain = (chars: string) => chars.replace(/\s+/gu, " ")

const paraAt = (text: Text, at: number) => text.paras[at] ?? text.paras.at(-1)!

function mergedText(now: Text, was: Text, wanted: Text, keep: Keep): Text {
  const retyped = plain(now.chars) !== plain(was.chars)
  const words =
    retyped || keep([now.chars, now.spans], [was.chars, was.spans], [wanted.chars, wanted.spans]) ? now : wanted
  const paras = words.paras.map((_, at) => mergedFields(paraAt(now, at), paraAt(was, at), paraAt(wanted, at), keep))
  return { ...mergedFields(now, was, wanted, keep), chars: words.chars, spans: words.spans, paras }
}

const ownedBy = (pair: Pair, prop: PropName, root: boolean) => pair.set.has(prop) || keptByHand(prop, root)

function mergedBound(pair: Pair, root: boolean, ids: ReadonlyMap<NodeId, NodeId>): Bound | undefined {
  const next = propOf(pair.next, "bound") ?? {}
  const now = propOf(pair.current, "bound") ?? {}
  const was = propOf(pair.base, "bound") ?? {}
  const handSet = (field: string) => {
    const prop = field.split(".")[0] as PropName
    if (!ownedBy(pair, prop, root)) return false
    if (pair.current !== undefined && was[field] !== undefined && now[field] === undefined) return true
    const merged = { [prop]: mergedValue(prop, pair, root, ids) }
    return !sameValue(fieldValue(merged, field), fieldValue(pair.next, field))
  }
  const fields = [...new Set([...Object.keys(next), ...Object.keys(now)])]
  const kept = fields.flatMap((field) => {
    const hand = handSet(field)
    const name = (hand ? now : next)[field]
    const left =
      hand && pair.set.has(field.split(".")[0]!) && name !== undefined && !pair.follows(pair.current, field, name)
    return name === undefined || left ? [] : [[field, name] as const]
  })
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

function mergedValue(prop: PropName, pair: Pair, root: boolean, ids: ReadonlyMap<NodeId, NodeId>): unknown {
  if (prop === "bound") return mergedBound(pair, root, ids)
  const wanted = remappedValue(prop, propOf(pair.next, prop), ids)
  if (pair.current === undefined || pair.base === undefined || !ownedBy(pair, prop, root)) return wanted
  const keep = pair.set.has(prop) ? changed : untouched
  const now = propOf(pair.current, prop)
  const was = propOf(pair.base, prop)
  if (now !== undefined && was !== undefined && wanted !== undefined) {
    if (prop === "box") return mergedFields(now as Box, was as Box, wanted as Box, keep)
    if (prop === "text") return mergedText(now as Text, was as Text, wanted as Text, keep)
  }
  return keep(now, was, propOf(pair.next, prop)) ? now : wanted
}

export function compileRebuild(draft: Draft, intent: Extract<Intent, { op: "rebuild" }>): void {
  const target = living(draft, intent.target, "target")
  if (propOf(target, "origin") === undefined) stop("shape", target.id, "target", "form", { code: "block-root" })
  const base = treeOf(draft, intent.base, "base")
  const next = treeOf(draft, intent.next, "next")
  if (propOf(next.root, "origin") === undefined) stop("shape", undefined, "next", "form", { code: "block-root" })
  const seen = draft.reading.read ?? draft.doom
  const drawn = draft.reading.drawn?.get(target.id)
  const setHere = (current: Node | undefined): ReadonlySet<string> => {
    if (current === undefined || seen === draft.doom) return new Set()
    const then = seen.revs.get(current.id)
    const revs = [...(draft.doom.revs.get(current.id) ?? [])]
    return new Set(revs.flatMap(([prop, at]) => (at === then?.get(prop) || drawn?.has(at) === true ? [] : [prop])))
  }
  let variables: Variables | undefined
  const follows = (node: Node | undefined, field: string, name: string) => {
    const { theme, size } = deckOf(draft.doom)
    variables ??= draft.placement.variables(theme, size)
    return sameValue(fieldValue(node, field), boundValue(variables, name, field))
  }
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
  const sameBlock = oldOrigin?.block === newOrigin?.block
  const renames = sameBlock ? labelRenamed(oldOrigin?.props, newOrigin?.props) : []
  const rename = renamedBy(renames)
  const renamedOnce = new Map<string, Node | null>()
  for (const [old, was] of renames.length === 0 ? [] : onceBase) {
    if (onceNext.has(old)) continue
    const name = rename(old)
    if (name !== old && onceNext.has(name)) renamedOnce.set(name, renamedOnce.has(name) ? null : was)
  }
  const pair = (current: Node | undefined, was: Node | undefined, wanted: Node): void => {
    pairs.push({
      current,
      base: was,
      next: wanted,
      set: setHere(current),
      follows,
    })
    ids.set(wanted.id, current?.id ?? draft.mint())
    if (current !== undefined) kept.add(current.id)
    const nows = current === undefined ? [] : childrenOf(draft.doom, current.id)
    const bases = was === undefined ? [] : childrenOf(base.doom, was.id)
    const children = childrenOf(next.doom, wanted.id)
    for (const child of children) {
      const keyed = matches.get(child.id)
      if (keyed !== undefined) {
        pair(keyed.current, keyed.base, child)
        continue
      }
      const name = nameOf(child)
      const once = name !== undefined && onceNext.has(name) && onceNow.has(name) && onceBase.has(name)
      const now = once ? matchingLayer([onceNow.get(name)!], child) : matchingLayer(nows, child)
      const before = once ? onceBase.get(name) : bases.find((each) => nameOf(each) === name)
      if (now !== undefined && before?.type === child.type && !reserved.has(now.id) && !kept.has(now.id)) {
        pair(now, before, child)
        continue
      }
      if (renames.length > 0 && name !== undefined && before === undefined) {
        const former = bases.filter((each) => {
          const old = nameOf(each)
          return (
            old !== undefined &&
            each.type === child.type &&
            rename(old) === name &&
            !children.some((sibling) => nameOf(sibling) === old)
          )
        })
        const candidate = former.length === 1 ? former[0] : former.length === 0 ? renamedOnce.get(name) : undefined
        if (candidate != null) {
          const old = nameOf(candidate)
          const live =
            former.length === 1 ? matchingLayer(nows, candidate) : old === undefined ? undefined : onceNow.get(old)
          if (live?.type === child.type && !kept.has(live.id) && !reserved.has(live.id)) {
            pair(live, candidate, child)
            continue
          }
        }
      }
      pair(undefined, undefined, child)
    }
  }
  pair(target, base.root, next.root)
  const baseByCurrent = new Map<NodeId, Node>()
  const findBase = (current: Node, was: Node): void => {
    baseByCurrent.set(current.id, was)
    const children = childrenOf(base.doom, was.id)
    for (const node of childrenOf(draft.doom, current.id)) {
      const child = matchingLayer(children, node)
      if (child !== undefined) findBase(node, child)
    }
  }
  const handProps = ["text", "fills", "strokes", "hidden"] satisfies readonly PropName[]
  const lostEdits = (node: Node): readonly NodeId[] => {
    if (kept.has(node.id)) return []
    const was = baseByCurrent.get(node.id)
    return [
      ...(handProps.some((prop) => !sameValue(propOf(node, prop), propOf(was, prop))) ? [node.id] : []),
      ...childrenOf(draft.doom, node.id).flatMap(lostEdits),
    ]
  }
  const dropped = [...kept].flatMap((id) => childrenOf(draft.doom, id).filter((child) => !kept.has(child.id)))
  if (dropped.length > 0) findBase(target, base.root)
  const writes = draft.writes
  const first = writes.length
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
  for (const node of dropped) writes.push({ node: node.id, prop: "parent", value: null, rebuildDrop: lostEdits(node) })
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
