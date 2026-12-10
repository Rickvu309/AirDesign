import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { Sql } from "../platform/pool.js"

type Key = "box" | "parent"
type Row = { readonly node: string; readonly prop: Key; readonly value: unknown }

const scannedSql = `
with recursive positions as materialized (
  select distinct on (write ->> 'node', write ->> 'prop')
    write ->> 'node' as node, write ->> 'prop' as prop, write -> 'value' as value
  from deck.doom_edit cross join lateral jsonb_array_elements(coalesce(edit -> 'writes', edit -> 'kept')) with ordinality as w(write, at)
  where deck = $1 and rev <= $2 and write ->> 'prop' in ('box', 'parent')
  order by write ->> 'node', write ->> 'prop', rev desc, at desc
), ancestors(node) as (
  select unnest($3::text[])
  union
  select value ->> 'id' from positions join ancestors using (node)
  where prop = 'parent' and value ->> 'id' is not null
)
select node, prop, value from positions join ancestors using (node)
`

const nodesSql = `
select id, node -> 'box' as box, node -> 'parent' as parent, revs -> 'box' as box_rev, revs -> 'parent' as parent_rev
from deck.doom_node where deck = $1 and id = any($2::text[])`

const replacedSql = "select rev, replaced from deck.doom_edit where deck = $1 and rev = any($2::integer[])"

type Held = {
  readonly id: string
  readonly box: unknown
  readonly parent: unknown
  readonly box_rev: unknown
  readonly parent_rev: unknown
}
type Replaced = { readonly node: string; readonly key: string; readonly value: unknown; readonly rev: unknown }
type Cell = { readonly node: string; readonly prop: Key; value: unknown; rev: number | null }

async function walkedBack(db: Sql, deck: DeckId, rev: number, cells: Cell[]): Promise<boolean> {
  for (let open = cells.filter((cell) => cell.rev !== null && cell.rev > rev); open.length > 0;) {
    const revs = [...new Set(open.map((cell) => cell.rev))]
    const { rows } = await db.query<{ rev: number; replaced: readonly Replaced[] | null }>(replacedSql, [deck, revs])
    const edits = new Map(rows.map((row) => [row.rev, row.replaced]))
    for (const cell of open) {
      const replaced = edits.get(cell.rev!)
      if (!Array.isArray(replaced)) return false
      const before = replaced.find((each) => each.node === cell.node && each.key === cell.prop)
      if (before !== undefined && before.rev !== null && typeof before.rev !== "number") return false
      cell.value = before?.value ?? null
      cell.rev = before === undefined ? null : (before.rev as number | null)
    }
    open = open.filter((cell) => cell.rev !== null && cell.rev > rev)
  }
  return true
}

async function foldedRows(
  db: Sql,
  deck: DeckId,
  rev: number,
  nodes: readonly string[],
): Promise<readonly Row[] | undefined> {
  const rows: Row[] = []
  const seen = new Set<string>()
  for (let next = [...new Set(nodes)]; next.length > 0;) {
    for (const node of next) seen.add(node)
    const held = (await db.query<Held>(nodesSql, [deck, next])).rows
    if (held.length !== next.length) return undefined
    const cells: Cell[] = []
    for (const row of held)
      for (const [prop, value, at] of [
        ["box", row.box, row.box_rev],
        ["parent", row.parent, row.parent_rev],
      ] as const) {
        if (at === null) {
          if (value !== null) return undefined
          continue
        }
        if (typeof at !== "number") return undefined
        cells.push({ node: row.id, prop, value, rev: at })
      }
    if (!(await walkedBack(db, deck, rev, cells))) return undefined
    const written = cells.filter((cell) => cell.rev !== null)
    rows.push(...written.map(({ node, prop, value }) => ({ node, prop, value })))
    next = [
      ...new Set(
        written.flatMap(({ prop, value }) => {
          const id = prop === "parent" && value !== null ? (value as { id?: unknown }).id : undefined
          return typeof id === "string" && !seen.has(id) ? [id] : []
        }),
      ),
    ]
  }
  return rows
}

export async function positionRows(
  db: Sql,
  deck: DeckId,
  rev: number,
  nodes: readonly doom.NodeId[],
): Promise<readonly Row[]> {
  return (await foldedRows(db, deck, rev, nodes)) ?? (await scannedRows(db, deck, rev, nodes))
}

async function scannedRows(db: Sql, deck: DeckId, rev: number, nodes: readonly doom.NodeId[]): Promise<readonly Row[]> {
  return (await db.query<Row>(scannedSql, [deck, rev, nodes])).rows
}
