import type { Doom, Landed, Node, Write } from "../model/index.js"
import { parentOf, propOf } from "../model/index.js"
import { readLanded } from "../model/index.js"
import { type NodeId, type Rev, readNodeId, readRev } from "../model/index.js"
import { changedBlockLayers, keepInsertedRoots, linkedInserts } from "./inserted-roots.js"
import type { PropName, WriteKey } from "../model/index.js"
import { readWriteKey } from "../model/index.js"
import { lineEndsBack } from "./line-ends-back.js"
import { linkKeptOff } from "./link-back.js"
import { onStandingLayers, type LayerPositions } from "./standing-layers.js"
import { type Refusal, isRefusal, refuse } from "../model/index.js"
import { type Theme, type ThemeKey, themeKeys, themeValueAt } from "../model/index.js"
import { entryOf, isDefinitionWriteKey, isValueWriteKey, valueOf } from "../model/index.js"
import { handFieldOf, isHandWriteKey } from "../model/index.js"
import { pinnedSince } from "./definition-rules.js"
import { followingLook, runBoundBack } from "./bound-in-fold.js"
import type { Bound } from "../model/index.js"

export type Replaced = {
  readonly node: NodeId
  readonly key: WriteKey
  readonly value: unknown
  readonly rev: Rev | null
}
export type RunEdit = Landed & { readonly replaced: readonly Replaced[] }
export type Undone = {
  readonly writes: readonly Write[]
  readonly kept: readonly NodeId[]
  readonly left: readonly NodeId[]
  readonly waiting: readonly NodeId[]
}

type Cell = { readonly node: NodeId; readonly key: WriteKey }
type Restore = { readonly cell: Cell; readonly value: unknown; readonly base: Rev }

const cellName = ({ node, key }: Cell) => `${node}\u0000${key}`

export function cellsOf(edit: Pick<Landed, "writes">): readonly Cell[] {
  const cells = new Map<string, Cell>()
  for (const { node, prop } of edit.writes) {
    if (prop === "type") continue
    for (const key of prop === "theme" ? themeKeys : [prop]) cells.set(cellName({ node, key }), { node, key })
  }
  return [...cells.values()]
}

export function valueIn(node: Node | undefined, key: WriteKey): unknown {
  if (node === undefined) return null
  const value = key.startsWith("theme.")
    ? themeValueAt((node as { theme: Theme }).theme, key as ThemeKey)
    : isDefinitionWriteKey(key)
      ? propOf(node, "definitions")?.[entryOf(key)]
      : isValueWriteKey(key)
        ? propOf(node, "values")?.[valueOf(key)]
        : isHandWriteKey(key)
          ? propOf(node, "hand")?.[handFieldOf(key)]
          : (node as Record<string, unknown>)[key as PropName]
  return value ?? null
}

export function replacedBy(before: Doom, edit: Pick<Landed, "writes">): readonly Replaced[] {
  return cellsOf(edit)
    .filter(({ node, key }) => key === "parent" || before.nodes.has(node))
    .map(({ node, key }) => ({
      node,
      key,
      value: valueIn(before.nodes.get(node), key),
      rev: before.revs.get(node)?.get(key) ?? null,
    }))
}

const deleted = (doom: Doom, node: NodeId) => parentOf(doom.nodes.get(node)) === null

function keptOf(now: Doom, edits: readonly Landed[], mine: ReadonlySet<Rev>): ReadonlySet<NodeId> {
  const since = edits[0]?.rev ?? now.rev
  const touchedSince = (node: NodeId) =>
    [...(now.revs.get(node)?.values() ?? [])].some((at) => at > since && !mine.has(at))
  const subtree = (node: NodeId): NodeId[] => [node, ...(now.children.get(node) ?? []).flatMap(subtree)]
  const roots = new Set(edits.flatMap(({ writes }) => [...linkedInserts(writes)]))
  const { members, kept } = changedBlockLayers(now, roots, since, mine)
  for (const node of pinnedSince(now, edits, (at) => mine.has(at))) kept.add(node)
  for (const edit of edits)
    for (const write of edit.writes) {
      if (write.prop !== "type" || members.has(write.node) || kept.has(write.node) || deleted(now, write.node)) continue
      const under = subtree(write.node)
      if (under.some(touchedSince)) for (const each of under) kept.add(each)
    }
  return kept
}

function ordered(now: Doom, writes: readonly Write[]): readonly Write[] {
  const moves = writes.filter((write) => write.prop === "parent" && write.value !== null)
  const movedTo = new Map(moves.map((write) => [write.node, (write.value as { id: NodeId } | null)?.id ?? null]))
  const depth = (node: NodeId): number => {
    let at = node
    for (let hops = 0; hops <= now.nodes.size; hops += 1) {
      const next = movedTo.has(at) ? movedTo.get(at)! : (parentOf(now.nodes.get(at))?.id ?? null)
      if (next === null) return movedTo.has(at) ? now.nodes.size : hops
      at = next
    }
    return now.nodes.size
  }
  const depths = new Map(moves.map((write) => [write.node, depth(write.node)]))
  return [
    ...[...moves].sort((one, other) => depths.get(one.node)! - depths.get(other.node)!),
    ...writes.filter((write) => write.prop !== "parent"),
    ...writes.filter((write) => write.prop === "parent" && write.value === null),
  ]
}

function unshownOf(now: Doom, standing: readonly Write[], moved: readonly NodeId[]): ReadonlyMap<NodeId, boolean> {
  const landed = new Map(
    standing.flatMap((each) => (each.prop === "parent" ? [[each.node, each.value as { id: NodeId } | null]] : [])),
  )
  const above = (node: NodeId) => (landed.has(node) ? landed.get(node) : parentOf(now.nodes.get(node)))
  const chain = (node: NodeId): NodeId[] | undefined => {
    const frames: NodeId[] = []
    let parent = above(node)
    for (let hops = 0; parent != null && hops <= now.nodes.size; hops += 1) {
      frames.push(parent.id)
      parent = above(parent.id)
    }
    return parent === undefined ? undefined : frames
  }
  const unshown = new Map(
    moved.flatMap((node) => {
      const frames = chain(node)
      return frames === undefined ? [] : [[node, frames] as const]
    }),
  )
  return new Map([...unshown].map(([node, frames]) => [node, !frames.some((frame) => unshown.has(frame))]))
}

const framesOf = (doom: Doom) => (node: NodeId) => parentOf(doom.nodes.get(node))?.id

function settle(
  now: Doom,
  edits: readonly RunEdit[],
  kept: ReadonlySet<NodeId>,
  restored: readonly Restore[],
  started: LayerPositions | Doom | undefined,
  mine: ReadonlySet<Rev>,
): Undone {
  const parents = new Map(
    restored.filter(({ cell }) => cell.key === "parent").map(({ cell, value }) => [cell.node, value]),
  )
  const gone = (node: NodeId) => (parents.has(node) ? parents.get(node) === null : deleted(now, node))
  const then = started === undefined ? undefined : "nodes" in started ? framesOf(started) : started.parent
  const writes = linkKeptOff(
    now,
    restored
      .filter(({ cell }) => cell.key === "parent" || !gone(cell.node))
      .map(({ cell, value, base }) => ({ node: cell.node, prop: cell.key, value, base })),
    edits[0]?.rev ?? now.rev,
    (at) => mine.has(at),
    then,
  )
  const roots = [...kept].filter((node) => !kept.has(parentOf(now.nodes.get(node))?.id as NodeId))
  const measuredIn = new Map<NodeId, NodeId | null>()
  for (const edit of edits)
    for (const was of edit.replaced)
      if (was.key === "parent" && !measuredIn.has(was.node))
        measuredIn.set(was.node, (was.value as { readonly id: NodeId } | null)?.id ?? null)
  const step = started === undefined ? undefined : { before: started, writes: edits.flatMap((edit) => edit.writes) }
  const standing = onStandingLayers(
    now,
    writes,
    edits.at(-1)?.rev ?? now.rev,
    edits[0]?.rev ?? now.rev,
    measuredIn,
    step,
  )
  const left = writes
    .filter((each) => each.prop === "parent" && each.value !== null && !standing.includes(each))
    .map((each) => each.node)
  const back = standing.filter((each) => each.prop === "parent" && each.value !== null).map((each) => each.node)
  const unshown = unshownOf(now, standing, [...left, ...back])
  const inserted = new Set(
    edits.flatMap(({ replaced }) =>
      replaced.flatMap(({ node, key, rev }) => (key === "parent" && rev === null ? [node] : [])),
    ),
  )
  return {
    writes: ordered(
      now,
      keepInsertedRoots(now, standing, (node) => inserted.has(node)),
    ),
    kept: roots,
    left: left.filter((node) => !unshown.has(node)),
    waiting: [...left, ...back].filter((node) => unshown.get(node) === true),
  }
}

function writerOf(now: Doom, edits: readonly RunEdit[], mine: ReadonlySet<Rev>, cell: Cell): Rev | undefined {
  const at = now.revs.get(cell.node)?.get(cell.key)
  if (at === undefined || !mine.has(at) || edits.some((edit) => edit.rev === at)) return at
  const name = cellName(cell)
  return edits.findLast((edit) => edit.replaced.some(({ node, key }) => cellName({ node, key }) === name))?.rev
}

export function invertRun(
  now: Doom,
  edits: readonly RunEdit[],
  owned: ReadonlySet<Rev> = new Set(),
  started?: LayerPositions | Doom,
): Undone {
  const mine = new Set<Rev>([...owned, ...edits.map((edit) => edit.rev)])
  const writer = new Map<string, Rev | null | undefined>()
  const restored = new Map<string, Restore>()
  const chosen: RunEdit[] = []
  const kept = keptOf(now, edits, mine)
  const currentWriter = (was: Replaced) => {
    const name = cellName(was)
    if (!writer.has(name)) writer.set(name, writerOf(now, edits, mine, was))
    return writer.get(name)
  }
  for (const source of edits.toReversed()) {
    const stays = ({ node }: { readonly node: NodeId }) => !kept.has(node)
    const edit = { ...source, writes: source.writes.filter(stays), replaced: source.replaced.filter(stays) }
    chosen.push(edit)
    for (const was of edit.replaced) {
      if (was.key === "bound") continue
      const name = cellName(was)
      const other = currentWriter(was)
      if (other !== edit.rev) {
        if (was.key !== "geometry" || other == null || restored.has(name) || edits.some((each) => each.rev === other))
          continue
        const wrote = edit.writes.findLast((write) => write.node === was.node && write.prop === was.key)?.value
        const ends = lineEndsBack(was.value, valueIn(now.nodes.get(was.node), was.key), wrote)
        if (ends !== undefined) restored.set(name, { cell: was, value: ends, base: other })
        continue
      }
      restored.set(name, { cell: was, value: was.value, base: now.revs.get(was.node)!.get(was.key)! })
      writer.set(name, was.rev)
    }
  }
  chosen.reverse()
  const bounds = boundsBack(now, chosen, mine)
  const after = new Map(bounds.map(({ cell, value }) => [cell.node, value as Bound | null]))
  const followed = [...restored.values()].map((each) =>
    each.cell.key === "parent"
      ? each
      : { ...each, value: followingLook(now, each.cell.node, each.cell.key, each.value, after.get(each.cell.node)) },
  )
  return settle(now, chosen, kept, [...followed, ...bounds], started, mine)
}

function boundsBack(now: Doom, edits: readonly RunEdit[], mine: ReadonlySet<Rev>): readonly Restore[] {
  const first = new Map<NodeId, Replaced>()
  for (const { replaced } of edits)
    for (const was of replaced) if (was.key === "bound" && !first.has(was.node)) first.set(was.node, was)
  return [...first.values()].flatMap((was) => {
    const value = runBoundBack(now, was.node, edits, was.value as Bound | null, mine)
    const base = now.revs.get(was.node)?.get("bound")
    return value === undefined || base === undefined ? [] : [{ cell: was, value, base }]
  })
}

export function readRunEdit(raw: unknown, rawReplaced: unknown, doom: Doom): RunEdit | Refusal {
  if (!Array.isArray(rawReplaced)) return refuse("shape")
  const landed = readLanded(raw, doom)
  if (isRefusal(landed)) return landed
  const replaced: Replaced[] = []
  for (const each of rawReplaced) {
    const cell = (typeof each === "object" && each !== null ? each : {}) as Record<string, unknown>
    const node = readNodeId(cell.node)
    const key = readWriteKey(cell.key)
    const at = cell.rev === null ? null : readRev(cell.rev)
    if (node === undefined || key === undefined || at === undefined) return refuse("shape")
    replaced.push({
      node,
      key,
      value: cell.value ?? null,
      rev: at,
    })
  }
  return { ...landed, replaced }
}
