import { inTransaction, type Sql } from "../platform/pool.js"

export type FeedbackHandled = { readonly at: Date; readonly by: string }
export type FeedbackRow = {
  readonly id: string
  readonly email: string
  readonly name: string
  readonly at: Date
  readonly text: string
  readonly sender: "person" | "agent"
  readonly page: "home" | "editor" | null
  readonly version: string
  readonly linear_issue: string | null
  readonly handled: FeedbackHandled | null
}

type Whose = { readonly email?: string; readonly without?: readonly string[] }
type StoredRow = Omit<FeedbackRow, "handled"> & { readonly handled_at: Date | null; readonly handled_by: string | null }

const latest = `left join lateral (
  select case when handled then at end as handled_at, case when handled then admin end as handled_by
  from session.feedback_change where feedback = f.id order by id desc limit 1
) c on true`
const whose = "($1::text is null or f.email = $1) and lower(f.email) <> all($2::text[])"

function whoseValues(ask: Whose) {
  return [ask.email ?? null, ask.without ?? []]
}

export async function feedbackRows(
  db: Sql,
  ask: Whose & { readonly handled?: boolean; readonly most: number },
): Promise<FeedbackRow[]> {
  const found = await db.query<StoredRow>(
    `select f.id, f.email, coalesce(a.name, '') as name, f.at, f.text, f.sender, f.page, f.app_commit as version,
       f.linear_issue, c.handled_at, c.handled_by
     from session.feedback f join session.account a on a.email = f.email ${latest}
     where ${whose} and ($3::boolean is null or (c.handled_at is not null) = $3)
     order by case when $3 then c.handled_at else f.at end desc, f.id limit $4`,
    [...whoseValues(ask), ask.handled ?? null, ask.most],
  )
  return found.rows.map(({ handled_at, handled_by, ...row }) => ({
    ...row,
    handled: handled_at === null || handled_by === null ? null : { at: handled_at, by: handled_by },
  }))
}

export async function feedbackTotals(
  db: Sql,
  ask: Whose,
): Promise<{ readonly open: number; readonly handled: number }> {
  const found = await db.query<{ open: number; handled: number }>(
    `select count(*) filter (where c.handled_at is null)::int as open, count(c.handled_at)::int as handled
     from session.feedback f ${latest} where ${whose}`,
    whoseValues(ask),
  )
  return found.rows[0] ?? { open: 0, handled: 0 }
}

export function markFeedback(
  db: Sql,
  ask: {
    readonly id: string
    readonly handled: boolean
    readonly by: string
    readonly agent: boolean
    readonly once: string
    readonly now: number
  },
): Promise<FeedbackHandled | null | "gone"> {
  const once = `${ask.by}_${ask.once}`
  return inTransaction(db, async (client) => {
    const held = await client.query("select 1 from session.feedback where id = $1 for update", [ask.id])
    if (held.rows.length === 0) return "gone"
    const changes = await client.query<{ at: Date; admin: string; handled: boolean; repeated: boolean }>(
      `select at, admin, handled, exists (select 1 from session.feedback_change where feedback = $1 and once = $2) as repeated
       from session.feedback_change where feedback = $1 order by id desc limit 1`,
      [ask.id, once],
    )
    const last = changes.rows[0]
    const now = last?.handled === true ? { at: last.at, by: last.admin } : null
    if (last?.repeated === true || (now !== null) === ask.handled) return now
    const at = new Date(ask.now)
    await client.query(
      "insert into session.feedback_change (feedback, once, at, handled, admin, by_agent) values ($1, $2, $3, $4, $5, $6)",
      [ask.id, once, at, ask.handled, ask.by, ask.agent],
    )
    return ask.handled ? { at, by: ask.by } : null
  })
}

type FeedbackChangeRow = {
  readonly id: string
  readonly at: Date
  readonly admin: string
  readonly by_agent: boolean | null
  readonly email: string
  readonly handled: boolean
  readonly text: string
}

export async function feedbackChanges(
  db: Sql,
  most: number,
): Promise<{ readonly total: number; readonly rows: readonly FeedbackChangeRow[] }> {
  const [counted, found] = await Promise.all([
    db.query<{ total: number }>("select count(*)::int as total from session.feedback_change"),
    db.query<FeedbackChangeRow>(
      `select c.id, c.at, c.admin, c.by_agent, f.email, c.handled, f.text
       from session.feedback_change c join session.feedback f on f.id = c.feedback
       order by c.at desc, c.id desc limit $1`,
      [most],
    ),
  ])
  return { total: counted.rows[0]?.total ?? 0, rows: found.rows }
}
