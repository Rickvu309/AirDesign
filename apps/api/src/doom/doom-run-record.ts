import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { Sql } from "../platform/pool.js"

const runSql = `
select rev, edit, replaced, landed < now() - make_interval(days => $4) as expired
from deck.doom_edit
where deck = $1 and edit -> 'author' ->> 'run' = $2
  and edit -> 'runUndo' ->> 'undone' is distinct from 'true'
  and rev >= coalesce((
    select max(rev) from deck.doom_edit
    where deck = $1 and edit -> 'author' ->> 'run' = $2 and edit -> 'runUndo' ->> 'undone' = 'false'
  ), 0)
order by rev limit $3
`

const runEdits = 500

type RunRow = {
  readonly rev: number
  readonly edit: doom.Edit
  readonly replaced: readonly doom.Replaced[] | null
  readonly expired: boolean
}

function replacedValues(cells: readonly doom.Replaced[]): readonly doom.Replaced[] {
  const added = new Set(cells.flatMap(({ node, key, rev }) => (key === "parent" && rev === null ? [node] : [])))
  return cells.filter(({ node, key, rev }) => key === "parent" || rev !== null || !added.has(node))
}

export async function readRunRecord(db: Sql, deck: DeckId, run: string) {
  const result = await db.query<RunRow>(runSql, [deck, run, runEdits + 1, doom.limits.undoDays])
  if (result.rows.some(({ expired }) => expired)) return { ok: false, refusal: "expired" } as const
  if (result.rows.length > runEdits) return { ok: false, refusal: "size" } as const
  const rows = result.rows.map(({ expired: _, ...row }) => ({
    ...row,
    replaced: Array.isArray(row.replaced) ? replacedValues(row.replaced) : null,
  }))
  const insertsOnly = rows.every(({ replaced }) =>
    replaced?.every(({ key, value, rev }) => key === "parent" && value === null && rev === null),
  )
  const edits: doom.Landed[] = []
  const replaced: (readonly doom.Replaced[])[] = []
  let bytes = 0
  for (const row of rows) {
    const cells = row.replaced
    if (cells === null) return { ok: false, refusal: "payload" } as const
    const writes = insertsOnly
      ? row.edit.writes.filter(({ prop }) => prop === "type" || prop === "origin")
      : row.edit.writes
    const edit = { ...row.edit, writes, rev: doom.rev(row.rev) }
    bytes += doom.bytesOf(JSON.stringify(edit)) + doom.bytesOf(JSON.stringify(cells)) + 2
    if (bytes > doom.limits.bytes) return { ok: false, refusal: "size" } as const
    edits.push(edit)
    replaced.push(cells)
  }
  return { ok: true, edits, replaced } as const
}
