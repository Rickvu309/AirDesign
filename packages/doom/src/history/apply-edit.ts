import type { RevisionKey } from "../model/index.js"
import type { NodeId, Rev } from "../model/index.js"
import { type NodeType, type PropName, holds, props } from "../model/index.js"
import { readWriteIn } from "../model/index.js"
import { type Refusal, isRefusal, refuse } from "../model/index.js"
import type { Landed, Node, Run, Doom, Write } from "../model/index.js"
import { carryDeck, deckNode, onDeck, parentOf, propOf, siblingOrder, slideOf } from "../model/index.js"
import { type Counts, carryCounts, countDelta, countsOf, hasDeck, noChange } from "./edit-counts.js"
import { parentLanding } from "../model/index.js"
import type { End } from "../model/index.js"
import { carryAttached, freedInFold } from "./lost-ends.js"
import { type Theme, themeKeys, withThemeValue } from "../model/index.js"
import { deltaOver } from "../model/index.js"
import { insertedBlock } from "./inserted-roots.js"
import { dropUnshownCreated } from "./unshown-created.js"
import { definitionWriteRefusal, definitionsRefusal, settledDefinitions } from "./definition-rules.js"
import { type DeckDefinitions, withDefinition, withFilmEntry } from "../model/index.js"
import { cellOf, holderOf, marksAfter, unclassified } from "../model/index.js"
import { filmRefusal } from "./film-rules.js"
import { valuesAfter } from "./value-rules.js"
import { nestedPastLimit, overLimit, textPastLimit } from "./edit-limits.js"
import { guardRun } from "./run-guard.js"
import { boundInFold } from "./bound-in-fold.js"
import { holdsAlready } from "./holds-already.js"
import { movedUnderRunUndo } from "./run-undo-fence.js"
import { relinkedOver } from "./link-back.js"
import { forgetKept, heldUnder, holdsAny, underDropped } from "./held-under.js"

type Parent = { readonly id: NodeId; readonly at: string }
type Working = {
  readonly nodes: Map<NodeId, Node>
  readonly revs: Map<NodeId, Map<RevisionKey, Rev>>
  readonly children: Map<NodeId, NodeId[]>
  readonly runs: Map<string, Run>
  readonly created: Set<NodeId>
  readonly ownNodes: Set<NodeId>
  readonly copied: Set<NodeId>
  readonly ownRevs: Set<NodeId>
  readonly keptDeleted: Set<NodeId>
  readonly dropped: Set<NodeId>
  readonly kept: Set<NodeId>
  regrouped: boolean
}

const takesBackDelete = (doom: Doom, write: Write) => parentLanding(doom, [write], write) === "restore"

function staysDeleted(doom: Doom, writes: readonly Write[]): Set<NodeId> {
  const dropping = new Set<NodeId>()
  const restoring = new Set<NodeId>()
  for (const write of writes) {
    const fate = parentLanding(doom, writes, write)
    if (fate === "drop") dropping.add(write.node)
    else if (fate === "restore") restoring.add(write.node)
  }
  for (const id of restoring) dropping.delete(id)
  return dropping
}

function open(doom: Doom): Working {
  const nodes = deltaOver(doom.nodes)
  carryDeck(doom, nodes)
  return {
    nodes,
    revs: deltaOver(doom.revs as ReadonlyMap<NodeId, Map<RevisionKey, Rev>>),
    children: deltaOver(doom.children as ReadonlyMap<NodeId, NodeId[]>),
    runs: new Map(doom.runs),
    created: new Set(),
    ownNodes: new Set(),
    copied: new Set(),
    ownRevs: new Set(),
    keptDeleted: new Set(),
    dropped: new Set(),
    kept: new Set(),
    regrouped: false,
  }
}

function stamp(work: Working, node: NodeId, keys: readonly RevisionKey[], at: Rev): void {
  let revs = work.revs.get(node)
  if (revs === undefined || !work.ownRevs.has(node)) {
    revs = new Map(revs)
    work.revs.set(node, revs)
    work.ownRevs.add(node)
  }
  for (const key of keys) revs.set(key, at)
}

function stampOne(work: Working, node: NodeId, key: RevisionKey, at: Rev): void {
  let revs = work.revs.get(node)
  if (revs === undefined || !work.ownRevs.has(node)) {
    revs = new Map(revs)
    work.revs.set(node, revs)
    work.ownRevs.add(node)
  }
  revs.set(key, at)
}

function setProp(work: Working, node: Node, key: PropName, value: unknown, at: Rev): Node {
  if (work.ownNodes.has(node.id)) {
    const record = node as unknown as Record<string, unknown>
    record.rev = at
    if (value === null && key !== "parent") delete record[key]
    else record[key] = value
    return node
  }
  const next: Record<string, unknown> = { ...node, rev: at }
  if (value === null && key !== "parent") delete next[key]
  else next[key] = value
  const result = next as Node
  work.nodes.set(node.id, result)
  work.ownNodes.add(node.id)
  return result
}

function siblings(work: Working, parent: NodeId): NodeId[] {
  const list = work.children.get(parent) ?? []
  if (work.copied.has(parent)) return list
  const own = [...list]
  work.children.set(parent, own)
  work.copied.add(parent)
  return own
}

function insertChild(work: Working, parent: NodeId, node: NodeId): void {
  const list = siblings(work, parent)
  const order = siblingOrder(work.nodes)
  const earlier = (other: NodeId) => order(other, node) < 0
  const last = list.at(-1)
  if (last === undefined || earlier(last)) {
    list.push(node)
    return
  }
  let low = 0
  let high = list.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (earlier(list[middle]!)) low = middle + 1
    else high = middle
  }
  list.splice(low, 0, node)
}

function removeChild(work: Working, parent: NodeId, node: NodeId): void {
  const list = siblings(work, parent)
  const index = list.indexOf(node)
  if (index >= 0) list.splice(index, 1)
  if (list.length > 0) return
  work.children.delete(parent)
  work.copied.delete(parent)
}

function place(work: Working, node: Node, value: Parent | null, at: Rev): void {
  const was = parentOf(node)
  const next = setProp(work, node, "parent", value, at)
  if (was !== undefined && was !== null) removeChild(work, was.id, node.id)
  if (value !== null) insertChild(work, value.id, next.id)
  work.regrouped = true
}

function lastSlide(work: Working, doom: Doom, landed: Landed): NodeId | undefined {
  const now = { ...doom, nodes: work.nodes }
  for (const each of [...landed.writes].reverse()) {
    const slide = slideOf(now, each.node)
    if (slide !== undefined) return slide
  }
  return undefined
}

function changedSlides(work: Working, before: Doom, previous: readonly NodeId[] = []) {
  if (work.ownRevs.size === 0) return previous
  const after = { ...before, nodes: work.nodes, children: work.children }
  const slides = new Set(previous)
  for (const node of work.ownRevs) {
    const source = slideOf(before, node)
    const destination = slideOf(after, node)
    if (source !== undefined) slides.add(source)
    if (destination !== undefined) slides.add(destination)
  }
  return [...slides]
}

function write(
  work: Working,
  doom: Doom,
  landed: Landed,
  raw: Write,
  known: Known,
  lookup: { readonly type: (node: NodeId) => NodeType | undefined },
): Refusal | undefined {
  const read = readWriteIn(raw, lookup)
  if (isRefusal(read)) return read
  const { node: id, prop: key, value } = read
  if (key === "type") {
    if (work.nodes.has(id)) return refuse("shape", id, key)
    if (value === "deck" && (known.deck() || [...work.created].some((made) => work.nodes.get(made)?.type === "deck")))
      return refuse("limit", id, key)
    work.nodes.set(id, { id, rev: landed.rev, type: value as NodeType } as Node)
    work.created.add(id)
    work.ownNodes.add(id)
    stampOne(work, id, "type", landed.rev)
    return undefined
  }
  if (work.keptDeleted.has(id)) return undefined
  const node = work.nodes.get(id)!
  if (key !== "parent" && parentOf(node) === null) return refuse("missing", id, key)
  if (landed.author.kind === "agent" && !work.created.has(id)) {
    const guarded = work.runs.get(landed.author.run ?? "")?.guarded
    if (guarded?.has(id) || (key === "parent" && guarded !== undefined && holdsAny(work, id, guarded)))
      return refuse("person", id, key)
  }
  if (key === "product" && !work.created.has(id))
    return { ...refuse("shape", id, key), field: key, expect: { code: "product-fixed" } }
  const cell = cellOf(key)
  const was = doom.revs.get(id)?.get(key)
  if (was !== undefined) {
    const stale = read.base === undefined ? props[holderOf(cell)].conflict === "base" : read.base < was
    if (stale && cell.kind !== "binding" && !holdsAlready(node, read, cell)) return refuse("stale", id, key)
  }
  if (relinkedOver(doom, read)) return refuse("stale", id, key)

  switch (cell.kind) {
    case "parent":
      return landParent(work, doom, read, node, value as Parent | null, landed.rev)
    case "theme": {
      const theme = (node as { theme?: Theme }).theme
      if (theme === undefined) return refuse("missing", id, key)
      setProp(work, node, "theme", withThemeValue(theme, cell.key, value), landed.rev)
      stamp(work, id, ["theme", key], landed.rev)
      return undefined
    }
    case "mark": {
      const hand = marksAfter(node, cell.field, value, id)
      if (isRefusal(hand)) return hand
      setProp(work, node, "hand", hand, landed.rev)
      stampOne(work, id, key, landed.rev)
      return undefined
    }
    case "value": {
      const values = valuesAfter(node, cell.name, value, id)
      if (isRefusal(values)) return values
      setProp(work, node, "values", values, landed.rev)
      stampOne(work, id, key, landed.rev)
      return undefined
    }
    case "film": {
      if (node.type !== "deck") return refuse("shape", id, key)
      const film = withFilmEntry(propOf(node, "film"), cell.entry, value)
      setProp(work, node, "film", film ?? null, landed.rev)
      stampOne(work, id, key, landed.rev)
      return undefined
    }
    case "definition": {
      const refused = definitionWriteRefusal(node, cell.entry, value, id)
      if (refused !== undefined) return refused
      if (value === null && propOf(node, "definitions")?.[cell.entry] === undefined) return undefined
      const definitions = withDefinition(
        propOf(node, "definitions"),
        cell.entry,
        value as DeckDefinitions[string] | null,
      )
      setProp(work, node, "definitions", definitions ?? null, landed.rev)
      stampOne(work, id, key, landed.rev)
      return undefined
    }
    case "field":
    case "whole":
    case "link":
    case "binding":
    case "type":
      if (key === "hand") return refuse("shape", id, key)
      setProp(work, node, key as PropName, value, landed.rev)
      if (key === "theme") stamp(work, id, ["theme", ...themeKeys], landed.rev)
      else stampOne(work, id, key, landed.rev)
      if (key === "hidden") work.regrouped = true
      return undefined
    default:
      return unclassified(cell)
  }
}

function landParent(work: Working, doom: Doom, read: Write, node: Node, parent: Parent | null, at: Rev) {
  const { node: id, prop: key } = read
  const restoringBlock = read.blockUndo === "restore"
  if (restoringBlock && (!work.created.has(id) || propOf(node, "origin") === undefined)) return refuse("shape", id, key)
  if (parent !== null) {
    const target = work.nodes.get(parent.id)
    if (
      target === undefined ||
      (parentOf(target) === null && !restoringBlock && !takesBackDelete(doom, read)) ||
      (work.dropped.size > 0 && underDropped(work, parent.id))
    )
      return refuse("missing", id, key)
    if (!(holds[target.type] as readonly NodeType[]).includes(node.type)) return refuse("shape", id, key)
    if (heldUnder(work, id, parent.id)) return refuse("cycle", id, key)
  }
  if (parent === null) {
    forgetKept(work, id)
    if (parentOf(doom.nodes.get(id)) !== null) work.dropped.add(id)
  } else {
    work.dropped.delete(id)
    if (work.kept.has(id)) underDropped(work, parent.id)
  }
  place(work, node, parent, at)
  stampOne(work, id, "parent", at)
  return undefined
}

function settleDefinitions(work: Working, doom: Doom, landed: Landed): Refusal | undefined {
  const after = { ...doom, nodes: work.nodes, children: work.children }
  const deck = deckNode(after)
  if (deck === undefined) return undefined
  const settled = settledDefinitions(doom, after, landed.writes)
  if (settled.held !== propOf(deck, "definitions"))
    setProp(work, work.nodes.get(deck.id)!, "definitions", settled.held ?? null, landed.rev)
  for (const id of settled.unlinked) setProp(work, work.nodes.get(id)!, "origin", null, landed.rev)
  return definitionsRefusal(work.nodes, work.nodes.get(deck.id), landed.writes)
}

function keepLiveEnds(work: Working, doom: Doom, landed: Landed): void {
  let seen: Set<NodeId> | undefined
  for (const each of landed.writes) {
    if (each.prop !== "geometry") continue
    const id = each.node
    if (seen?.has(id)) continue
    seen ??= new Set()
    seen.add(id)
    const node = work.nodes.get(id)
    const line = propOf(node, "geometry")
    const was = propOf(doom.nodes.get(id), "geometry")
    if (node === undefined || line?.kind !== "line" || was?.kind !== "line") continue
    if (parentOf(node)?.id !== parentOf(doom.nodes.get(id))?.id) continue
    const kept = (end: End, stored: End) => ("node" in end && !onDeck(work.nodes, end.node) ? stored : end)
    const start = kept(line.start, was.start)
    const end = kept(line.end, was.end)
    if (start !== line.start || end !== line.end) setProp(work, node, "geometry", { ...line, start, end }, landed.rev)
  }
}

export { type Counts, countsOf, hasDeck }
type Known = {
  readonly accepting?: boolean
  readonly counts: () => Counts
  readonly deck: () => boolean
  readonly partial?: true
  readonly freeing?: true
  readonly scratch?: true
}
export type Landing = { readonly doom: Doom; readonly delta: Counts }

function protect(work: Working, landed: Landed): void {
  if (landed.author.kind !== "person") return
  const touched = landed.writes.flatMap((each) => (work.nodes.has(each.node) ? [each.node] : []))
  for (const [name, run] of work.runs)
    if (run.phase === "running") work.runs.set(name, { ...run, guarded: new Set([...run.guarded, ...touched]) })
}

function discardInsertedBlocks(work: Working, before: Doom, writes: readonly Write[]): Refusal | undefined {
  for (const write of writes) {
    if (write.blockUndo !== "discard") continue
    const tree = insertedBlock(before, write.node)
    if (
      write.base === undefined ||
      tree[0]?.rev !== write.base ||
      parentOf(work.nodes.get(write.node)) !== null ||
      tree.some(
        (node) =>
          (node.id !== write.node && work.nodes.get(node.id) !== node) ||
          work.children.get(node.id) !== before.children.get(node.id),
      )
    )
      return refuse("stale", write.node, "parent")
    for (const { id } of tree) {
      work.nodes.delete(id)
      work.revs.delete(id)
      work.children.delete(id)
    }
    const gone = new Set(tree.map(({ id }) => id))
    for (const [name, run] of work.runs)
      work.runs.set(name, { ...run, guarded: new Set([...run.guarded].filter((id) => !gone.has(id))) })
  }
  return undefined
}

const readMoved = (doom: Doom, landed: Landed): boolean =>
  landed.readBase !== undefined &&
  (landed.runUndo === undefined ? landed.readBase !== doom.rev : movedUnderRunUndo(doom, landed, landed.readBase))

export function landEdit(doom: Doom, landed: Landed, known: Known): Landing | Refusal {
  if (doom.onces.has(landed.once)) return { doom, delta: noChange }
  if (landed.rev <= doom.rev || readMoved(doom, landed)) return refuse("stale")
  const work = open(doom)
  const fenced = guardRun(work, landed)
  if (fenced !== undefined) return fenced
  if (
    known.accepting === true &&
    landed.readBase !== undefined &&
    landed.writes.length === 0 &&
    landed.phase === undefined &&
    landed.runUndo === undefined
  )
    return { doom, delta: noChange }
  for (const id of staysDeleted(doom, landed.writes)) work.keptDeleted.add(id)
  const deep = nestedPastLimit(doom, landed.writes, work.keptDeleted)
  if (deep !== undefined) return deep
  const lookup = { type: (node: NodeId) => work.nodes.get(node)?.type }
  for (const each of landed.writes) {
    const refusal = write(work, doom, landed, each, known, lookup)
    if (refusal !== undefined) return refusal
  }
  keepLiveEnds(work, doom, landed)
  for (const [id, bound] of boundInFold(doom, { ...doom, nodes: work.nodes }, landed)) {
    setProp(work, work.nodes.get(id)!, "bound", bound, landed.rev)
    stampOne(work, id, "bound", landed.rev)
  }
  if (known.freeing !== true) {
    const freed = freedInFold(doom, { ...doom, nodes: work.nodes, children: work.children }, landed.writes)
    if (isRefusal(freed)) return freed
    for (const [id, line] of freed) {
      setProp(work, work.nodes.get(id)!, "geometry", line, landed.rev)
      stamp(work, id, ["geometry"], landed.rev)
    }
  }
  for (const id of work.created) {
    const node = work.nodes.get(id)!
    if (node.type !== "deck" && parentOf(node) === undefined) return refuse("shape", id)
  }
  dropUnshownCreated(work, landed.writes)
  const delta = countDelta(work, doom, landed)
  const crowded = overLimit(delta, known.counts) ?? textPastLimit(work.nodes, doom, landed.writes)
  if (crowded !== undefined) return crowded
  if (known.partial !== true && delta.slides < 0 && known.counts().slides + delta.slides <= 0)
    return refuse("last-slide")
  const turned = landed.runUndo === undefined ? undefined : work.runs.get(landed.runUndo.run)
  const ownUndo =
    landed.author.kind === "agent" && landed.author.run === landed.runUndo?.run && turned?.agent === landed.author.id
  if (landed.runUndo !== undefined && (turned === undefined || (landed.author.kind !== "person" && !ownUndo)))
    return refuse("shape")
  if (landed.runUndo !== undefined && turned !== undefined)
    work.runs.set(landed.runUndo.run, {
      ...turned,
      undone: landed.runUndo.undone,
      ...(landed.author.kind === "person" && landed.runUndo.undone ? { phase: "stopped" as const } : {}),
    })
  const name = landed.author.kind === "agent" ? landed.author.run : undefined
  const own = name === undefined ? undefined : work.runs.get(name)
  if (name !== undefined && own !== undefined) {
    const slide = lastSlide(work, doom, landed)
    const changed = landed.runUndo === undefined ? changedSlides(work, doom, own.changedSlides) : []
    const deckAppearance =
      landed.runUndo === undefined &&
      landed.writes.some(
        ({ node, prop }) =>
          work.nodes.get(node)?.type === "deck" && (prop === "size" || holderOf(cellOf(prop)) === "theme"),
      )
    work.runs.set(name, {
      ...own,
      ...(landed.writes.length > 0 && landed.runUndo?.run !== name ? { wrote: landed.rev, undone: false } : {}),
      ...(slide === undefined ? {} : { slide }),
      ...(changed.length === 0 ? {} : { changedSlides: changed }),
      ...(deckAppearance ? { deckAppearanceRev: landed.rev } : {}),
      ...(landed.phase === "stop" ? { phase: "stopped" as const } : {}),
    })
  }
  protect(work, landed)
  const discarded = discardInsertedBlocks(work, doom, landed.writes)
  if (discarded !== undefined) return discarded
  if (
    known.scratch !== true &&
    landed.writes.some(({ prop }) => prop === "origin" || prop === "parent" || cellOf(prop).kind === "definition")
  ) {
    const refused = settleDefinitions(work, doom, landed)
    if (refused !== undefined) return refused
  }
  const unfit =
    known.scratch === true
      ? undefined
      : filmRefusal({ ...doom, nodes: work.nodes, children: work.children }, landed.writes)
  if (unfit !== undefined) return unfit
  const landedDoom: Doom = {
    nodes: work.nodes,
    revs: work.revs,
    children: work.children,
    rev: landed.rev,
    onces: deltaOver(doom.onces).set(landed.once, landed.rev),
    runs: work.runs,
  }
  carryCounts(doom, landedDoom, delta)
  carryAttached(doom.nodes, work.nodes, work.ownNodes)
  return { doom: landedDoom, delta }
}

export function applyEdit(doom: Doom, landed: Landed): Doom | Refusal {
  const landing = landEdit(doom, landed, { counts: () => countsOf(doom), deck: () => hasDeck(doom) })
  return isRefusal(landing) ? landing : landing.doom
}

export function applyBeforeFreeing(doom: Doom, landed: Landed): Doom | Refusal {
  const landing = landEdit(doom, landed, { counts: () => countsOf(doom), deck: () => hasDeck(doom), freeing: true })
  return isRefusal(landing) ? landing : landing.doom
}

export function applyStep(doom: Doom, landed: Landed): Doom | Refusal {
  const landing = landEdit(doom, landed, {
    counts: () => countsOf(doom),
    deck: () => hasDeck(doom),
    partial: true,
  })
  return isRefusal(landing) ? landing : landing.doom
}
