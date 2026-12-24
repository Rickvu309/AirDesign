import type { Sql } from "../platform/pool.js"

export type AccountRow = { readonly email: string; readonly name: string; readonly created: Date | null }
export type FeedbackRow = {
  readonly email: string
  readonly at: Date
  readonly text: string
  readonly sender: "person" | "agent"
  readonly linear_issue: string | null
}

export async function accountRows(db: Sql, email?: string): Promise<AccountRow[]> {
  const found = await db.query<AccountRow>(
    `select email, coalesce(name, '') as name, case when created = '-infinity' then null else created end as created
     from session.account where $1::text is null or email = $1`,
    [email ?? null],
  )
  return found.rows
}

export async function feedbackRows(db: Sql, email?: string): Promise<FeedbackRow[]> {
  const found = await db.query<FeedbackRow>(
    `select email, at, text, sender, linear_issue from session.feedback
     where $1::text is null or email = $1 order by at desc limit 200`,
    [email ?? null],
  )
  return found.rows
}
