import type { Sql } from "../platform/pool.js"

export type AccountRow = { readonly email: string; readonly name: string; readonly created: Date | null }

export async function accountRows(db: Sql, email?: string): Promise<AccountRow[]> {
  const found = await db.query<AccountRow>(
    `select email, coalesce(name, '') as name, case when created = '-infinity' then null else created end as created
     from session.account where $1::text is null or email = $1`,
    [email ?? null],
  )
  return found.rows
}
