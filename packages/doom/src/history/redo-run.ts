import type { Doom, Edit, Landed, Node, NodeId, Write } from "../model/index.js"
import { healWrites, isRefusal, props, readLanded, type Refusal } from "../model/index.js"
import { cellsOf, readRunEdit, type RunEdit } from "./invert-run.js"
import { landOn } from "./land.js"
import { type UndoBy, type Undoing, undo } from "./undo.js"

export type RunTurn = { readonly undo: RunEdit; readonly inserts: readonly Landed[] }
export type RunTurnJson = { readonly edit: unknown; readonly replaced: unknown; readonly inserts: readonly unknown[] }

export function readRunTurn(raw: RunTurnJson, fold: Doom): RunTurn | Refusal {
  const known = new Map(fold.nodes)
  const inserts: Landed[] = []
  for (const each of raw.inserts) {
    const read = readLanded(each, { ...fold, nodes: known })
    if (isRefusal(read)) return read
    for (const { node, prop, value } of read.writes)
      if (prop === "type" && !known.has(node)) known.set(node, { id: node, rev: read.rev, type: value } as Node)
    inserts.push(read)
  }
  const undo = readRunEdit(raw.edit, raw.replaced, { ...fold, nodes: known })
  return isRefusal(undo) ? undo : { undo, inserts }
}

export type Redoing = Undoing | Refusal | { readonly changed: readonly NodeId[] }

function blockWrites(edit: Pick<Edit, "writes">, roots: readonly NodeId[]): readonly Write[] | undefined {
  const cells = new Map(edit.writes.map((write) => [`${write.node}/${write.prop}`, write]))
  const created = new Set([...cells.values()].flatMap((write) => (write.prop === "type" ? [write.node] : [])))
  if (roots.some((root) => !created.has(root))) return undefined
  const children = new Map<NodeId, NodeId[]>()
  for (const write of cells.values()) {
    if (write.prop !== "parent" || !created.has(write.node)) continue
    const parent = props.parent.read(write.value)
    if (parent === null || isRefusal(parent)) continue
    const list = children.get(parent.id) ?? []
    list.push(write.node)
    children.set(parent.id, list)
  }
  const block = new Set(roots)
  for (const id of block) for (const child of children.get(id) ?? []) block.add(child)
  const parents: Write[] = []
  const values: Write[] = []
  const types: Write[] = []
  for (const { node, prop, value } of cells.values()) {
    if (!block.has(node)) continue
    if (prop === "parent")
      parents.push({ node, prop, value, ...(roots.includes(node) ? { blockUndo: "restore" } : {}) })
    else (prop === "type" ? types : values).push({ node, prop, value })
  }
  return [...types, ...values, ...parents]
}

type Blocks = { readonly writes: readonly Write[]; readonly back: readonly NodeId[] }

function discardedBack(now: Doom, turn: RunTurn): Blocks | undefined {
  const roots = new Map<number, NodeId[]>()
  for (const { node, blockUndo, base } of turn.undo.writes) {
    if (blockUndo !== "discard") continue
    if (base === undefined) return undefined
    roots.set(base, [...(roots.get(base) ?? []), node])
  }
  const back = [...roots.values()].flat().filter((root) => now.nodes.has(root))
  if (back.length > 0) return { writes: [], back }
  const writes: Write[] = []
  for (const [base, group] of roots) {
    const inserted = turn.inserts.find((edit) => edit.rev === base)
    const restored = inserted === undefined ? undefined : blockWrites(inserted, group)
    if (restored === undefined) return undefined
    writes.push(...restored)
  }
  return { writes, back }
}

function inLook(fold: Doom, edit: Edit, by: UndoBy): Edit {
  if (by.variables === undefined) return edit
  const after = landOn(fold, edit)
  if (isRefusal(after)) return edit
  const nodes = new Set(edit.writes.map(({ node }) => node))
  const healed = new Map<string, unknown>(
    healWrites(after, by.variables, nodes).flatMap((write) =>
      write.prop === "bound" ? [] : [[`${write.node} ${write.prop}`, write.value] as const],
    ),
  )
  const writes = edit.writes.map((write) => {
    const key = `${write.node} ${write.prop}`
    return healed.has(key) ? { ...write, value: healed.get(key) } : write
  })
  return { ...edit, writes }
}

export function redoRun(now: Doom, turn: RunTurn, by: UndoBy): Redoing {
  const discarded = new Set(turn.undo.writes.flatMap(({ node, blockUndo }) => (blockUndo === "discard" ? [node] : [])))
  const kept = (cell: { readonly node: NodeId }) => !discarded.has(cell.node)
  const undone = { ...turn.undo, writes: turn.undo.writes.filter(kept), replaced: turn.undo.replaced.filter(kept) }
  const blocks = discardedBack(now, turn)
  if (blocks === undefined) return { refused: "missing" }
  const changed = new Set<NodeId>(blocks.back)
  for (const { node, key } of cellsOf(undone)) if (now.revs.get(node)?.get(key) !== turn.undo.rev) changed.add(node)
  if (changed.size > 0) return { changed: [...changed] }
  if (blocks.writes.length === 0 && undone.writes.length === 0) return { changed: [] }
  const restored = blocks.writes
  const inverted = undone.writes.length === 0 ? undefined : undo(now, { run: [undone] }, by)
  if (inverted !== undefined && isRefusal(inverted)) return inverted
  const asked: Edit = {
    once: by.once,
    author: by.author,
    writes: [...restored, ...(inverted?.edit.writes ?? [])],
    ...(by.readBase === undefined ? {} : { readBase: by.readBase }),
    ...(by.runUndo === undefined ? {} : { runUndo: by.runUndo }),
  }
  const edit = restored.length === 0 ? asked : inLook(now, asked, by)
  const after = landOn(now, edit)
  return isRefusal(after) ? after : { after, edit, kept: [], left: [], waiting: [] }
}
