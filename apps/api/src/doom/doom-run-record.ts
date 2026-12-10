import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { Sql } from "../platform/pool.js"

const runSql = `
select rev, edit, replaced, expired, before + bytes > $5 as over from (
  select rev, edit, replaced, expired, bytes, coalesce(sum(bytes) over (order by rev
    rows between unbounded preceding and 1 preceding), 0) as before
  from (
    select rev, edit, replaced, (landed < now() - make_interval(days => $4) or edit ? 'trimmed') as expired,
      octet_length(edit::text) + coalesce(octet_length(replaced::text), 0) as bytes
    from deck.doom_edit
    where deck = $1 and (edit -> 'author' ->> 'run' = $2 or edit -> 'runUndo' ->> 'run' = $2)
      and edit -> 'runUndo' ->> 'undone' is distinct from 'true'
      and rev >= coalesce((
        select max(rev) from deck.doom_edit
        where deck = $1 and edit -> 'runUndo' ->> 'run' = $2 and edit -> 'runUndo' ->> 'undone' = 'false'
          and (edit -> 'author' ->> 'run' = $2 or replaced is not null)
      ), 0)
      and (edit -> 'author' ->> 'run' = $2 or replaced is not null)
    order by rev limit $3
  ) run
) bounded
where before <= $5
order by rev
`

const lastTurnSql = `
select rev, edit, replaced, (landed < now() - make_interval(days => $3) or edit ? 'trimmed') as expired
from deck.doom_edit
where deck = $1 and edit -> 'runUndo' ->> 'run' = $2
order by rev desc limit 1
`

const insertedAtSql = "select rev, edit from deck.doom_edit where deck = $1 and rev = any($2::integer[])"

const runTimesSql = `
select edit -> 'author' ->> 'run' as run, max(landed) as at
from deck.doom_edit
where deck = $1 and edit -> 'author' ->> 'run' = any($2::text[]) and edit -> 'runUndo' is null
group by 1
`

export async function readRunTimes(db: Sql, deck: DeckId, runs: readonly string[]) {
  const { rows } = await db.query<{ run: string; at: Date }>(runTimesSql, [deck, runs])
  return Object.fromEntries(rows.map(({ run, at }) => [run, at.toISOString()]))
}

const runEdits = 500

type RunRow = {
  readonly rev: number
  readonly edit: doom.Edit
  readonly replaced: readonly doom.Replaced[] | null
  readonly expired: boolean
  readonly over?: boolean
}

function replacedValues(cells: readonly doom.Replaced[]): readonly doom.Replaced[] {
  const added = new Set(cells.flatMap(({ node, key, rev }) => (key === "parent" && rev === null ? [node] : [])))
  return cells.filter(({ node, key, rev }) => key === "parent" || rev !== null || !added.has(node))
}

export type UndoneTurn = {
  readonly edit: doom.Landed
  readonly replaced: readonly doom.Replaced[]
  readonly inserts: readonly doom.Landed[]
  readonly expired: boolean
}

async function readUndoneTurn(db: Sql, deck: DeckId, run: string): Promise<UndoneTurn | undefined> {
  const turn = (await db.query<RunRow>(lastTurnSql, [deck, run, doom.limits.undoDays])).rows[0]
  if (turn?.edit.runUndo?.undone !== true) return undefined
  const writes = turn.edit.writes
  const bases = [
    ...new Set(writes.flatMap(({ blockUndo, base }) => (blockUndo === "discard" && base !== undefined ? [base] : []))),
  ]
  const kept = writes.filter(({ blockUndo }) => blockUndo !== "discard")
  if (kept.length > 0 && !Array.isArray(turn.replaced)) return undefined
  const inserted = bases.length === 0 ? [] : (await db.query<RunRow>(insertedAtSql, [deck, bases])).rows
  if (inserted.length !== bases.length) return undefined
  return {
    edit: { ...turn.edit, rev: doom.rev(turn.rev) },
    replaced: turn.replaced ?? [],
    inserts: inserted.map((row) => ({ ...row.edit, rev: doom.rev(row.rev) })),
    expired: turn.expired,
  }
}

export async function readRunRecord(db: Sql, deck: DeckId, run: string, bound: number = doom.limits.bytes) {
  const record = await readRunEdits(db, deck, run, bound)
  if (!record.ok) return record
  const undone: UndoneTurn | undefined = await readUndoneTurn(db, deck, run)
  return { ...record, ...(undone === undefined ? {} : { undone }) }
}

async function readRunEdits(db: Sql, deck: DeckId, run: string, bound: number) {
  const result = await db.query<RunRow>(runSql, [deck, run, runEdits + 1, doom.limits.undoDays, bound])
  if (result.rows.some(({ expired }) => expired)) return { ok: false, refusal: "expired" } as const
  if (result.rows.length > runEdits || result.rows.some(({ over }) => over === true))
    return { ok: false, refusal: "size" } as const
  const rows = result.rows.map(({ expired: _, over: _over, ...row }) => ({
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
    if (bytes > bound) return { ok: false, refusal: "size" } as const
    edits.push(edit)
    replaced.push(cells)
  }
  return { ok: true, edits, replaced } as const
}
