import type { Sql } from "../platform/pool.js"

export type TurnGroup = {
  readonly email: string
  readonly day: string
  readonly model: string | null
  readonly finished: number
  readonly failed: number
  readonly stopped: number
  readonly open: number
  readonly cost: string
}
export type TurnSpeed = {
  readonly every: boolean
  readonly model: string | null
  readonly typical: number
  readonly slow: number
}

export async function turnGroups(db: Sql, since: Date): Promise<TurnGroup[]> {
  const found = await db.query<TurnGroup>(
    `select email, to_char(started at time zone 'UTC', 'YYYY-MM-DD') as day, model,
       (count(*) filter (where outcome <> 'open'))::int as finished,
       (count(*) filter (where outcome = 'released'))::int as failed,
       (count(*) filter (where outcome = 'dropped'))::int as stopped,
       (count(*) filter (where outcome = 'open'))::int as open,
       coalesce(sum(charged), 0)::text as cost
     from session.aira_turn where started >= $1 group by 1, 2, 3`,
    [since],
  )
  return found.rows
}

export async function turnSpeeds(db: Sql, since: Date, without: readonly string[]): Promise<TurnSpeed[]> {
  const found = await db.query<TurnSpeed>(
    `select grouping(model) = 1 as every, model,
       percentile_cont(0.5) within group (order by took)::float8 as typical,
       percentile_cont(0.95) within group (order by took)::float8 as slow
     from (
       select model, greatest(0, extract(epoch from ended - started) * 1000)::float8 as took
       from session.aira_turn
       where started >= $1 and outcome = 'settled' and ended is not null and lower(email) <> all($2::text[])
     ) as answered
     group by grouping sets ((), (model)) having count(*) > 0`,
    [since, [...without]],
  )
  return found.rows
}

export async function reachedAllowance(
  db: Sql,
  since: Date,
  allowance: number,
  without: readonly string[],
): Promise<number> {
  const found = await db.query<{ people: number }>(
    `select count(distinct email)::int as people
     from (
       select email, started, ceiling, sum(coalesce(charged, 0)) over (
         partition by email, date_trunc('week', started at time zone 'UTC') order by started, id
       ) as spent
       from session.aira_turn
       where started >= date_trunc('week', $1::timestamptz at time zone 'UTC') at time zone 'UTC'
         and outcome in ('settled', 'dropped') and lower(email) <> all($3::text[])
     ) as weeks
     where started >= $1 and spent + ceiling > $2`,
    [since, allowance, [...without]],
  )
  return found.rows[0]?.people ?? 0
}
