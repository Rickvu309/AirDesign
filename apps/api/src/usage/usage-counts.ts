import type { Sql } from "../platform/pool.js"

export async function creditCents(db: Sql, email: string): Promise<number> {
  const found = await db.query<{ cents: number }>("select cents from session.credits where email = $1", [email])
  return found.rows[0]?.cents ?? 0
}

export async function spentSince(db: Sql, email: string, monday: Date): Promise<number> {
  const found = await db.query<{ spent: string }>(
    "select spent::text as spent from session.aira_ledger where email = $1 and monday >= $2",
    [email, monday],
  )
  return Number(found.rows[0]?.spent ?? 0)
}
