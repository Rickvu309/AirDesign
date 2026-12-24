import type { Sql } from "../platform/pool.js"

export type AgentRow = { readonly principal: string; readonly name: string; readonly connected: Date | null }
type AgentChange = {
  readonly name: string
  readonly connected: Date | null
  readonly disconnected: Date | null
}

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

export async function agentChanges(db: Sql, email: string): Promise<AgentChange[]> {
  const found = await db.query<AgentChange>(
    `select coalesce(nullif(c.name, ''), 'Agent') as name, g.connected, g.disconnected
     from session.oauth_grant g join session.oauth_client c on c.id = g.client_id
     where g.principal = $1 and g.connected is not null`,
    [email],
  )
  return found.rows
}
