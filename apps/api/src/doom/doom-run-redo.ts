import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { Sql } from "../platform/pool.js"

const lastTurn = `
select edit from deck.doom_edit
where deck = $1 and edit -> 'runUndo' ->> 'run' = $2
order by rev desc limit 1`

const insertedAt = "select rev, edit from deck.doom_edit where deck = $1 and rev = any($2::integer[])"

function blockWrites(edit: doom.Edit, roots: readonly doom.NodeId[]): readonly doom.Write[] | undefined {
  const cells = new Map(edit.writes.map((write) => [`${write.node}/${write.prop}`, write]))
  const created = new Set([...cells.values()].flatMap((write) => (write.prop === "type" ? [write.node] : [])))
  if (roots.some((root) => !created.has(root))) return undefined
  const children = new Map<doom.NodeId, doom.NodeId[]>()
  for (const write of cells.values()) {
    if (write.prop !== "parent" || !created.has(write.node)) continue
    const parent = doom.props.parent.read(write.value)
    if (parent === null || doom.isRefusal(parent)) continue
    const list = children.get(parent.id) ?? []
    list.push(write.node)
    children.set(parent.id, list)
  }
  const block = new Set(roots)
  for (const id of block) for (const child of children.get(id) ?? []) block.add(child)
  const parents: doom.Write[] = []
  const values: doom.Write[] = []
  const types: doom.Write[] = []
  for (const { node, prop, value } of cells.values()) {
    if (!block.has(node)) continue
    if (prop === "parent")
      parents.push({ node, prop, value, ...(roots.includes(node) ? { blockUndo: "restore" } : {}) })
    else (prop === "type" ? types : values).push({ node, prop, value })
  }
  return [...types, ...values, ...parents]
}

export async function readRunRedo(db: Sql, deck: DeckId, run: string, agent: string) {
  const { rows } = await db.query<{ edit: doom.Edit }>(lastTurn, [deck, run])
  const undo = rows[0]?.edit
  const nothing = { ok: true, writes: [] } as const
  if (undo?.runUndo?.undone !== true || undo.author.kind !== "agent" || undo.author.id !== agent) return nothing

  const roots = new Map<number, doom.NodeId[]>()
  for (const { node, blockUndo, base } of undo.writes) {
    if (blockUndo !== "discard" || base === undefined) return nothing
    const group = roots.get(base) ?? []
    group.push(node)
    roots.set(base, group)
  }
  if (roots.size === 0) return nothing
  const saved = await db.query<{ rev: number; edit: doom.Edit }>(insertedAt, [deck, [...roots.keys()]])
  if (saved.rows.length !== roots.size) return nothing
  const writes: doom.Write[] = []
  for (const row of saved.rows) {
    const restored = blockWrites(row.edit, roots.get(row.rev) ?? [])
    if (restored === undefined) return nothing
    writes.push(...restored)
  }
  return { ok: true, writes } as const
}
