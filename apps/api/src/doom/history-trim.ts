import { limits } from "@airdesign/doom"
import { Client, Pool } from "pg"
import { inTransaction, type Sql } from "../platform/pool.js"

export const historyTrimOn = true

type TrimBound = { readonly rows: number; readonly milliseconds: number }

export const trimBound: TrimBound = { rows: 200, milliseconds: 250 }
const saveBound: TrimBound = { rows: trimBound.rows, milliseconds: 100 }
const heavyBounds: readonly TrimBound[] = [trimBound, { rows: 20, milliseconds: 1000 }, { rows: 1, milliseconds: 5000 }]

export type Trimmed = { readonly kind: string; readonly rows: number; readonly bytes: number }

const trimSql = "select kind, rows, bytes::text as bytes from deck.trim_history($1, $2, $3, $4, $5) order by kind"

const dueSql = `
select exists (
  select 1 from deck.doom d join deck.doom_edit e on e.deck = d.id and e.rev = d.trimmed + 1
  where d.id = $1 and e.landed < now() - make_interval(days => $2)
) as due`

const cancelled = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "57014"

async function trimmed(db: Sql, deck: string, most: number | null, until: Date | undefined, apply: boolean) {
  const { rows } = await db.query<{ kind: string; rows: number; bytes: string }>(trimSql, [
    deck,
    limits.undoDays,
    most,
    until ?? null,
    apply,
  ])
  return rows.map((row): Trimmed => ({ kind: row.kind, rows: row.rows, bytes: Number(row.bytes) }))
}

export function historyToTrim(db: Sql, deck: string, until?: Date): Promise<readonly Trimmed[]> {
  return trimmed(db, deck, null, until, false)
}

async function trimWithin(db: Sql, deck: string, bound: TrimBound, until?: Date) {
  return inTransaction(db, async (client) => {
    await client.query(`set local statement_timeout = ${String(bound.milliseconds)}`)
    return trimmed(client, deck, bound.rows, until, true)
  }).catch((error: unknown) => {
    if (cancelled(error)) return undefined
    throw error
  })
}

export async function trimHistory(db: Sql, deck: string, until?: Date): Promise<readonly Trimmed[]> {
  return (await trimWithin(db, deck, trimBound, until)) ?? []
}

export async function trimHeavyHistory(db: Sql, deck: string): Promise<readonly Trimmed[]> {
  for (const bound of heavyBounds) {
    const done = await trimWithin(db, deck, bound)
    if (done !== undefined) return done
  }
  throw new Error("one old edit took longer than the last bound")
}

const busy = (pool: Pool) => pool.waitingCount > 0 || (pool.idleCount === 0 && pool.totalCount >= pool.options.max)

export async function trimAfterSave(db: Sql, deck: string, on: boolean): Promise<void> {
  if (!on || !(db instanceof Pool) || busy(db)) return
  try {
    const { rows } = await db.query<{ due: boolean }>(dueSql, [deck, limits.undoDays])
    if (rows[0]?.due === true) await trimWithin(db, deck, saveBound)
  } catch {
    return
  }
}

const kinds = ["agent edit", "person edit", "run undo"] as const

const oldSql = `
select case when e.edit ? 'runUndo' then 'run undo' when e.edit #>> '{author,kind}' = 'agent' then 'agent edit' else 'person edit' end as kind,
  count(*)::text as rows,
  coalesce(sum(pg_column_size(e.edit) + coalesce(pg_column_size(e.replaced), 0)), 0)::text as bytes,
  count(distinct e.deck)::text as decks
from deck.doom d join deck.doom_edit e on e.deck = d.id and e.rev > d.trimmed
where e.landed < now() - make_interval(days => $1)
group by grouping sets ((1), ())`

type Old = { readonly kind: string | null; readonly rows: string; readonly bytes: string; readonly decks: string }

const counted = (old: Old | undefined) =>
  `${old?.rows ?? "0"} rows ${old?.bytes ?? "0"} bytes ${old?.decks ?? "0"} decks`

export function oldHistoryLine(rows: readonly Old[]): string | undefined {
  const all = rows.find((row) => row.kind === null)
  if (Number(all?.rows ?? 0) === 0) return undefined
  const each = kinds.map((kind) => `${kind} ${counted(rows.find((row) => row.kind === kind))}`)
  return `History older than ${String(limits.undoDays)} days, kept while trimming is off: ${each.join(", ")}, in all ${counted(all)}`
}

export const oldHistoryStopped = (milliseconds: number) =>
  `History older than ${String(limits.undoDays)} days: not counted, the count stopped after ${String(milliseconds)} ms`

const oldHistoryFailed = `History older than ${String(limits.undoDays)} days: not counted, the database did not answer`

export async function countOldHistory(url: string, write: (line: string) => void, milliseconds = 5000) {
  const client = new Client({
    connectionString: url,
    application_name: "history-count",
    statement_timeout: milliseconds,
    connectionTimeoutMillis: milliseconds,
  })
  client.on("error", () => undefined)
  try {
    await client.connect()
    const line = oldHistoryLine((await client.query<Old>(oldSql, [limits.undoDays])).rows)
    if (line !== undefined) write(line)
  } catch (error) {
    write(cancelled(error) ? oldHistoryStopped(milliseconds) : oldHistoryFailed)
  } finally {
    await client.end().catch(() => undefined)
  }
}
