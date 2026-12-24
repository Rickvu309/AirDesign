import type { Sql } from "../platform/pool.js"

export type AiraRow = {
  readonly email: string
  readonly total: string
  readonly turns: number
  readonly last: Date | null
}
type AiraFailures = { readonly email: string; readonly count: number; readonly last: Date }
export type AiraSpend = { readonly email: string; readonly day: Date; readonly cost: string }
export type AiraDay = { readonly day: string; readonly count: number; readonly cost: string }

export async function airaTotals(db: Sql, email?: string): Promise<AiraRow[]> {
  const found = await db.query<AiraRow>(
    `select email, coalesce(sum(charged), 0)::text as total, count(*)::int as turns, max(started) as last
     from session.aira_turn where $1::text is null or email = $1 group by email`,
    [email ?? null],
  )
  return found.rows
}

export async function airaSpends(
  db: Sql,
  period: { readonly from: Date; readonly before: { readonly from: Date; readonly to: Date } },
): Promise<AiraSpend[]> {
  const found = await db.query<AiraSpend>(
    `select email, date_trunc('day', started, 'UTC') as day, coalesce(sum(charged), 0)::text as cost
     from session.aira_turn where started >= $3 or (started >= $1 and started < $2) group by 1, 2`,
    [period.before.from, period.before.to, period.from],
  )
  return found.rows
}

export async function airaRecorded(db: Sql, by: Date): Promise<boolean> {
  const found = await db.query<{ known: boolean }>(
    "select exists (select 1 from session.aira_turn where started <= $1) as known",
    [by],
  )
  return found.rows[0]?.known ?? false
}

export async function airaFailures(db: Sql, since: Date): Promise<AiraFailures[]> {
  const found = await db.query<AiraFailures>(
    `select email, count(*)::int as count, max(started) as last
     from session.aira_turn where outcome = 'released' and request is not null and started >= $1 group by email`,
    [since],
  )
  return found.rows
}

export async function airaActiveDays(
  db: Sql,
  since: Date,
  email?: string,
): Promise<{ readonly email: string; readonly day: string }[]> {
  const found = await db.query<{ email: string; day: string }>(
    `select distinct email, to_char(started at time zone 'UTC', 'YYYY-MM-DD') as day
     from session.aira_turn where started >= $1 and ($2::text is null or email = $2)`,
    [since, email ?? null],
  )
  return found.rows
}

export async function airaDays(db: Sql, email: string, since: Date): Promise<AiraDay[]> {
  const found = await db.query<AiraDay>(
    `select to_char(started at time zone 'UTC', 'YYYY-MM-DD') as day, count(*)::int as count,
       coalesce(sum(charged), 0)::text as cost
     from session.aira_turn where email = $1 and started >= $2 group by 1`,
    [email, since],
  )
  return found.rows
}
