import type { Sql } from "../platform/pool.js"

export async function spentSince(db: Sql, email: string, monday: Date): Promise<number> {
  const found = await db.query<{ spent: string }>(
    "select spent::text as spent from session.aira_ledger where email = $1 and monday >= $2",
    [email, monday],
  )
  return Number(found.rows[0]?.spent ?? 0)
}

type CreditsWaiting = { readonly email: string; readonly joined: Date | null }

export async function creditsWaiting(db: Sql, email?: string): Promise<CreditsWaiting[]> {
  const found = await db.query<CreditsWaiting>(
    `select email, waitlisted_at as joined from session.credits
     where waitlisted and ($1::text is null or email = $1)`,
    [email ?? null],
  )
  return found.rows
}

export type WeekSpend = { readonly email: string; readonly spent: string; readonly credits: number }

export async function weekSpends(db: Sql, monday: Date): Promise<WeekSpend[]> {
  const found = await db.query<WeekSpend>(
    `select l.email, l.spent::text as spent, coalesce(c.cents, 0) as credits
     from session.aira_ledger l left join session.credits c on c.email = l.email
     where l.monday >= $1 and l.spent > 0`,
    [monday],
  )
  return found.rows
}
