import { fieldValue } from "../model/index.js"
import { sameValue } from "../model/index.js"
import { remappedValue } from "../history/index.js"
import { childrenOf, parentOf, propOf } from "../model/index.js"
import type { TreeNode } from "../history/index.js"
import type { Doom, Node } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { grownPiece } from "./intent-copy.js"
import { type Draft, living, put, stop } from "./intent-draft.js"
import type { Intent } from "./intent-read.js"
import { labelRenamed, renamedBy } from "../history/index.js"
import { drawnFresh, handOf, handWriteKey, heldByMark, keptByHand } from "../model/index.js"
import type { Bound, PropName, Props } from "../model/index.js"
import type { Text } from "../model/index.js"

type Tree = {
  readonly doom: Doom
  readonly root: Node
  readonly keys: ReadonlyMap<string, Node>
  readonly paths: ReadonlyMap<NodeId, readonly string[]>
  readonly was: ReadonlyMap<NodeId, readonly Place[]>
}
type Place = readonly string[]
type Pair = {
  readonly current: Node | undefined
  readonly base: Node | undefined
  readonly next: Node
  readonly marks: Hand
  readonly fresh: boolean
}
type Fields = Readonly<Record<string, unknown>>
type Hand = Props["hand"]
type KeyMatch = { readonly current: Node; readonly base: Node }
type Box = Props["box"]
type Merge = {
  readonly ids: ReadonlyMap<NodeId, NodeId>
  readonly older: (saved: string, drawn: string, layer?: string) => boolean
}

const unmerged: ReadonlySet<string> = new Set(["id", "rev", "type", "parent", "hand"])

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
  const paths = new Map<NodeId, readonly string[]>([[root.id, []]])
  const was = new Map<NodeId, readonly Place[]>()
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
      paths.set(child.id, [...paths.get(node.id)!, nameOf(child)!])
      if (part.was !== undefined) was.set(child.id, part.was)
      walk(child, part)
    })
  }
  walk(root, piece)
  return { doom: grown.doom, root, keys, paths, was }
}

const kindOf = (node: Node) => [node.type, propOf(node, "text") === undefined, propOf(node, "geometry")?.kind]

const sameKind = (one: Node | undefined, two: Node): one is Node =>
  one !== undefined && sameValue(kindOf(one), kindOf(two))

type Named = { readonly own: ReadonlyMap<string, Node>; readonly renamed: ReadonlyMap<string, Node | null> }

function placesIn(doom: Doom, root: Node, rename: (name: string) => string): (place: Place) => Node | undefined {
  const named = new Map<NodeId, Named>()
  const namedIn = (id: NodeId): Named => {
    const held = named.get(id)
    if (held !== undefined) return held
    const own = new Map<string, Node>()
    const renamed = new Map<string, Node | null>()
    for (const child of childrenOf(doom, id)) {
      const name = nameOf(child) ?? ""
      if (!own.has(name)) own.set(name, child)
      const now = rename(name)
      renamed.set(now, renamed.has(now) ? null : child)
    }
    const made = { own, renamed }
    named.set(id, made)
    return made
  }
  return (place) => {
    let at: Node | undefined = root
    for (const name of place) {
      if (at === undefined) return undefined
      const { own, renamed } = namedIn(at.id)
      at = own.get(name) ?? renamed.get(name) ?? undefined
    }
    return at
  }
}

function olderPlaces(tree: Tree): ReadonlyMap<string, Node | null> {
  const places = new Map<string, Node | null>()
  for (const [id, older] of tree.was)
    for (const place of older) {
      const key = place.join("\n")
      places.set(key, places.has(key) ? null : tree.doom.nodes.get(id)!)
    }
  return places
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

const plain = (chars: string) => chars.replace(/\s+/gu, " ")

const paraAt = (text: Text, at: number) => text.paras[at] ?? text.paras.at(-1)!

const figure = /\d[\d,]*(?:\.\d+)?%?/gu

function figuresOf(chars: string) {
  const numbers: string[] = []
  const words = plain(chars).replace(figure, (number) => {
    numbers.push(number.replace(/[,%]/gu, ""))
    return "#"
  })
  return { words, numbers }
}

const placesOf = (number: string) => number.split(".")[1]?.length ?? 0

function sameFigures(a: string, b: string): boolean {
  const [one, two] = [figuresOf(a), figuresOf(b)]
  if (one.words !== two.words || one.numbers.length !== two.numbers.length) return false
  return one.numbers.every((number, at) => {
    const other = two.numbers[at]!
    const places = Math.min(placesOf(number), placesOf(other))
    return Number(number).toFixed(places) === Number(other).toFixed(places)
  })
}

const printedEarlier = (now: Text, was: Text, older: Merge["older"]) =>
  plain(now.chars) !== plain(was.chars) && older(now.chars, was.chars)

const retyped = (now: Text, was: Text, older: Merge["older"]) =>
  !sameFigures(now.chars, was.chars) && !printedEarlier(now, was, older)

function mergedText(now: Text, was: Text, wanted: Text, older: Merge["older"]): Text {
  const redrawn = plain(was.chars) !== plain(wanted.chars)
  const styled = !printedEarlier(now, was, older) && !sameValue([now.chars, now.spans], [was.chars, was.spans])
  const words = retyped(now, was, older) || (styled && !redrawn) ? now : wanted
  const paras = words.paras.map((_, at) => mergedFields(paraAt(now, at), paraAt(was, at), paraAt(wanted, at)))
  return { ...mergedFields(now, was, wanted), chars: words.chars, spans: words.spans, paras }
}

function mergedBound(pair: Pair, root: boolean, merge: Merge): Bound | undefined {
  const next = propOf(pair.next, "bound") ?? {}
  const now = propOf(pair.current, "bound") ?? {}
  const was = propOf(pair.base, "bound") ?? {}
  const handSet = (field: string) => {
    const prop = field.split(".")[0] as PropName
    if (!keptByHand(prop, root)) return heldByMark(prop) && marked(pair.marks, field)
    if (keptByHand(prop, false) && marked(pair.marks, field)) return true
    if (keptByHand(prop, false) && pair.fresh) return false
    if (pair.current !== undefined && was[field] !== undefined && now[field] === undefined) return true
    const merged = { [prop]: mergedValue(prop, pair, root, merge) }
    return !sameValue(fieldValue(merged, field), fieldValue(pair.next, field))
  }
  const fields = [...new Set([...Object.keys(next), ...Object.keys(now)])]
  const kept = fields.flatMap((field) => {
    const name = (handSet(field) ? now : next)[field]
    return name === undefined ? [] : [[field, name] as const]
  })
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

const marked = (marks: Hand, field: string): boolean => {
  const [prop, key] = field.split(".")
  return marks[prop!] === true || marks[`${prop!}.${key ?? ""}`] === true
}

const inLayer =
  (older: Merge["older"], node: Node | undefined): Merge["older"] =>
  (saved, drawn) =>
    older(saved, drawn, node === undefined ? undefined : nameOf(node))

function guessed(prop: PropName, pair: Pair, wanted: unknown, older: Merge["older"]): unknown {
  const now = propOf(pair.current, prop)
  const was = propOf(pair.base, prop)
  if (now !== undefined && was !== undefined && wanted !== undefined) {
    if (prop === "box") return mergedFields(now as Box, was as Box, wanted as Box)
    if (prop === "text") return mergedText(now as Text, was as Text, wanted as Text, inLayer(older, pair.current))
  }
  const redrawn = prop === "text" && !sameValue(was, propOf(pair.next, prop))
  return sameValue(now, was) || redrawn ? wanted : now
}

function heldText(marks: Hand, now: Text, drawn: Text): Text {
  const own = (key: string) => marks[`text.${key}`] === true
  const words = own("chars") ? now : drawn
  const spans = own("spans") ? now.spans : words.spans
  const paras = words.paras.map((_, at) => paraAt(own("paras") ? now : drawn, at))
  return { ...(heldFields(marks, now, drawn) as Text), chars: words.chars, spans, paras }
}

function heldFields(marks: Hand, now: Fields, drawn: Fields): Fields {
  return Object.fromEntries(
    [...new Set([...Object.keys(now), ...Object.keys(drawn)])].flatMap((key) => {
      const value = marks[`text.${key}`] === true ? now[key] : drawn[key]
      return value === undefined ? [] : [[key, value] as const]
    }),
  )
}

function mergedValue(prop: PropName, pair: Pair, root: boolean, merge: Merge): unknown {
  if (prop === "bound") return mergedBound(pair, root, merge)
  const wanted = remappedValue(prop, propOf(pair.next, prop), merge.ids)
  if (pair.current === undefined || pair.base === undefined) return wanted
  if (!keptByHand(prop, root))
    return heldByMark(prop) && pair.marks[prop] === true ? propOf(pair.current, prop) : wanted
  if (!keptByHand(prop, false)) return guessed(prop, pair, wanted, merge.older)
  const drawn = pair.fresh ? wanted : guessed(prop, pair, wanted, merge.older)
  const now = propOf(pair.current, prop)
  if (prop !== "text") return pair.marks[prop] === true ? now : drawn
  if (!Object.keys(pair.marks).some((field) => field.startsWith("text."))) return drawn
  if (now === undefined || drawn === undefined) return now ?? drawn
  return heldText(pair.marks, now as Text, drawn as Text)
}

function keptMarks(pair: Omit<Pair, "marks">, older: Merge["older"]): Hand {
  const marks = handOf(pair.current)
  if (marks["text.spans"] !== true || marks["text.chars"] === true) return marks
  const now = propOf(pair.current, "text")
  const wanted = propOf(pair.next, "text")
  const drawn = (
    pair.fresh || pair.base === undefined ? wanted : guessed("text", { ...pair, marks }, wanted, older)
  ) as Text | undefined
  if (now !== undefined && drawn !== undefined && now.chars === drawn.chars) return marks
  return Object.fromEntries(Object.keys(marks).flatMap((field) => (field === "text.spans" ? [] : [[field, true]])))
}

export function compileRebuild(draft: Draft, intent: Extract<Intent, { op: "rebuild" }>): void {
  const target = living(draft, intent.target, "target")
  if (propOf(target, "origin") === undefined) stop("shape", target.id, "target", "form", { code: "block-root" })
  const base = treeOf(draft, intent.base, "base")
  const next = treeOf(draft, intent.next, "next")
  if (propOf(next.root, "origin") === undefined) stop("shape", undefined, "next", "form", { code: "block-root" })
  const seen = draft.reading.read ?? draft.doom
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
  const fresh = drawnFresh(target)
  const older = draft.placement.olderDrawing ?? (() => false)
  const freed = intent.release
  const released = (marks: Hand, node: Node | undefined): Hand =>
    freed === undefined || node?.id !== freed.node
      ? marks
      : Object.fromEntries(Object.keys(marks).flatMap((field) => (freed.fields.includes(field) ? [] : [[field, true]])))
  const later: Node[] = []
  const pair = (current: Node | undefined, was: Node | undefined, wanted: Node): void => {
    const made = { current, base: was, next: wanted, fresh }
    pairs.push({ ...made, marks: released(keptMarks(made, older), current) })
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
      if (next.was.has(child.id)) later.push(child)
      else pair(undefined, undefined, child)
    }
  }
  pair(target, base.root, next.root)
  const savedAt = placesIn(draft.doom, target, rename)
  const drawnAt = placesIn(base.doom, base.root, rename)
  for (const child of later) {
    const free = (node: Node | undefined) => sameKind(node, child) && !kept.has(node.id) && !reserved.has(node.id)
    const old = next.was.get(child.id)!.map(savedAt).find(free)
    const was = drawnAt(next.paths.get(child.id)!)
    if (old !== undefined && sameKind(was, child)) pair(old, was, child)
    else pair(undefined, undefined, child)
  }
  const baseByCurrent = new Map<NodeId, Node>()
  const olderBase = olderPlaces(base)
  const findBase = (current: Node, was: Node | undefined, place: Place): void => {
    if (was !== undefined) baseByCurrent.set(current.id, was)
    const children = was === undefined ? [] : childrenOf(base.doom, was.id)
    for (const node of childrenOf(draft.doom, current.id)) {
      const at = [...place, nameOf(node) ?? ""]
      const name = nameOf(node)
      const once = name !== undefined && onceNow.has(name) ? onceBase.get(name) : undefined
      const older = olderBase.get(at.join("\n")) ?? undefined
      const child = matchingLayer(children, node) ?? [older, once].find((each) => sameKind(each, node))
      findBase(node, child, at)
    }
  }
  const merge: Merge = { ids, older }
  const handProps = ["text", "fills", "strokes", "hidden"] satisfies readonly PropName[]
  const guessedLost = (node: Node) => {
    const was = baseByCurrent.get(node.id)
    return !fresh && handProps.some((prop) => editedByHand(node, was, prop))
  }
  const editedByHand = (node: Node, was: Node | undefined, prop: (typeof handProps)[number]) => {
    const now = propOf(node, prop)
    const then = propOf(was, prop)
    if (sameValue(now, then)) return false
    return (
      prop !== "text" ||
      now === undefined ||
      then === undefined ||
      retyped(now as Text, then as Text, inLayer(merge.older, node))
    )
  }
  const lostEdits = (node: Node): readonly NodeId[] => {
    if (kept.has(node.id)) return []
    const edited = Object.keys(handOf(node)).length > 0 || guessedLost(node)
    return [...(edited ? [node.id] : []), ...childrenOf(draft.doom, node.id).flatMap(lostEdits)]
  }
  const dropped = [...kept].flatMap((id) => childrenOf(draft.doom, id).filter((child) => !kept.has(child.id)))
  if (dropped.length > 0 && !fresh) findBase(target, base.root, [])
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
    const wrote = new Set<string>()
    for (const key of props) {
      if (unmerged.has(key)) continue
      const prop = key as PropName
      const value = mergedValue(prop, each, root, merge)
      const asserts = prop === "bound" && Object.keys(value ?? {}).some((field) => wrote.has(field.split(".")[0]!))
      if (sameValue(propOf(each.current, prop), value) && !asserts) continue
      wrote.add(prop)
      if (prop === "origin" || prop === "bound" || heldByMark(prop)) {
        const base = seen.revs.get(id)?.get(prop)
        writes.push({ node: id, prop, value: value ?? null, ...(base === undefined ? {} : { base }) })
      } else put(draft, id, { [prop]: value ?? null })
    }
    for (const field of Object.keys(handOf(each.current)))
      if (each.marks[field] !== true) writes.push({ node: id, prop: handWriteKey(field), value: null })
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
