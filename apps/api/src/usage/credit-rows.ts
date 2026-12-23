import { resetCents, type AdminCreditEntry, type Credits } from "@airdesign/catalog"
import type { Sql } from "../platform/pool.js"

type CreditRow = {
  readonly id: string
  readonly at: Date
  readonly kind: "reset" | "added" | "taken back"
  readonly cents: number
  readonly note: string | null
  readonly admin: string | null
  readonly takes: string | null
  readonly remaining: number | null
}

export async function creditRows(db: Sql, email: string, entry?: string): Promise<CreditRow[]> {
  const found = await db.query<CreditRow>(
    `select id, at, kind, cents, note, admin, takes,
      case when kind = 'added' then (cents + coalesce((select sum(taken.cents) from session.credit_history taken
        where taken.takes = history.id), 0))::int end as remaining
    from session.credit_history history
    where email = $1 and ($2::bigint is null or id = $2::bigint)
    order by id desc limit 100`,
    [email, entry ?? null],
  )
  return found.rows
}

export function ownEntry(row: CreditRow): Credits["history"][number] {
  const at = row.at.toISOString()
  if (row.kind === "added")
    return { id: row.id, at, cents: row.cents, kind: "added", ...(row.note === null ? {} : { note: row.note }) }
  if (row.kind === "taken back") return { id: row.id, at, cents: row.cents, kind: "taken back" }
  return { id: row.id, at, cents: -resetCents, kind: "reset" }
}

export function adminEntry(row: CreditRow, balance: number): AdminCreditEntry {
  const at = row.at.toISOString()
  const by = row.admin ?? ""
  if (row.kind === "added")
    return {
      id: row.id,
      at,
      kind: "added",
      cents: row.cents,
      ...(row.note === null ? {} : { note: row.note }),
      by,
      left: Math.max(0, Math.min(row.remaining ?? 0, balance)),
    }
  if (row.kind === "taken back")
    return { id: row.id, at, kind: "taken back", cents: row.cents, by, entry: row.takes ?? "" }
  return { id: row.id, at, kind: "reset", cents: -resetCents }
}
