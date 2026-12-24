import type { Sql } from "../platform/pool.js"

export type AgentRow = { readonly principal: string; readonly name: string; readonly connected: Date | null }
export type DayCount = { readonly day: string; readonly count: number }

export async function liveAgents(db: Sql, email?: string): Promise<AgentRow[]> {
  const found = await db.query<AgentRow>(
    `select g.principal, coalesce(nullif(c.name, ''), 'Agent') as name, min(g.connected) as connected
     from session.oauth_grant g join session.oauth_client c on c.id = g.client_id
     where not g.revoked and ($1::text is null or g.principal = $1)
     group by g.principal, coalesce(nullif(c.name, ''), 'Agent')`,
    [email ?? null],
  )
  return found.rows
}

export async function firstConnections(db: Sql): Promise<{ readonly principal: string; readonly connected: Date }[]> {
  const found = await db.query<{ principal: string; connected: Date }>(
    `select principal, min(connected) as connected from session.oauth_grant
     where connected is not null group by principal`,
  )
  return found.rows
}

export async function connectedDays(
  db: Sql,
  email: string,
  since: Date,
): Promise<(DayCount & { readonly name: string })[]> {
  const found = await db.query<DayCount & { readonly name: string }>(
    `select to_char(g.connected at time zone 'UTC', 'YYYY-MM-DD') as day,
       coalesce(nullif(c.name, ''), 'Agent') as name, count(*)::int as count
     from session.oauth_grant g join session.oauth_client c on c.id = g.client_id
     where g.principal = $1 and g.connected >= $2 group by 1, 2`,
    [email, since],
  )
  return found.rows
}
