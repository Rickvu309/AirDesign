import { limits } from "@airdesign/doom"
import { Pool } from "pg"
import { inTransaction, type Sql } from "../platform/pool.js"

export const trimBound = { rows: 200, milliseconds: 250 } as const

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

export async function trimHistory(db: Sql, deck: string, until?: Date): Promise<readonly Trimmed[]> {
  return inTransaction(db, async (client) => {
    await client.query(`set local statement_timeout = ${String(trimBound.milliseconds)}`)
    return trimmed(client, deck, trimBound.rows, until, true)
  }).catch((error: unknown) => {
    if (cancelled(error)) return []
    throw error
  })
}

export async function trimAfterSave(db: Sql, deck: string): Promise<void> {
  if (!(db instanceof Pool)) return
  const { rows } = await db.query<{ due: boolean }>(dueSql, [deck, limits.undoDays])
  if (rows[0]?.due === true) await trimHistory(db, deck)
}
