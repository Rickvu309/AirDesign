import type { Sql } from "../platform/pool.js"

export type DeckTotals = {
  readonly owner: string
  readonly decks: number
  readonly fresh: number
  readonly made: number
  readonly slides: number
  readonly edited: Date | null
}
export type OwnerDay = { readonly owner: string; readonly day: string }
export type EditDay = { readonly day: string; readonly agent: string | null; readonly count: number }
export type DeckDay = { readonly day: string; readonly count: number }

export async function deckTotals(db: Sql, monday: Date, owner?: string): Promise<DeckTotals[]> {
  const found = await db.query<DeckTotals>(
    `select owner, count(*) filter (where trashed is null)::int as decks,
       count(*) filter (where trashed is null and created >= $1)::int as fresh,
       count(*)::int as made,
       coalesce(sum(slides) filter (where trashed is null), 0)::int as slides,
       max(edited) as edited
     from deck.doom where $2::text is null or owner = $2 group by owner`,
    [monday, owner ?? null],
  )
  return found.rows
}

export async function ownerDays(db: Sql, first: Date, owner?: string): Promise<OwnerDay[]> {
  const found = await db.query<OwnerDay>(
    `select distinct d.owner, to_char(e.landed at time zone 'UTC', 'YYYY-MM-DD') as day
     from deck.doom_edit e join deck.doom d on d.id = e.deck
     where e.landed >= $1 and ($2::text is null or d.owner = $2)`,
    [first, owner ?? null],
  )
  return found.rows
}

export async function editDays(db: Sql, owner: string, since: Date): Promise<EditDay[]> {
  const found = await db.query<EditDay>(
    `select day, agent, (case when agent is null then count(*) else count(distinct run) end)::int as count
     from (select to_char(e.landed at time zone 'UTC', 'YYYY-MM-DD') as day,
         case when e.edit #>> '{author,kind}' = 'agent'
           then coalesce(nullif(e.edit #>> '{author,name}', ''), 'Agent') end as agent,
         coalesce(e.edit #>> '{author,run}', e.rev::text) as run
       from deck.doom_edit e join deck.doom d on d.id = e.deck
       where d.owner = $1 and e.landed >= $2) edits
     group by day, agent`,
    [owner, since],
  )
  return found.rows
}

export async function deckDays(db: Sql, owner: string, since: Date): Promise<DeckDay[]> {
  const found = await db.query<DeckDay>(
    `select to_char(created at time zone 'UTC', 'YYYY-MM-DD') as day, count(*)::int as count
     from deck.doom where owner = $1 and created >= $2 group by 1`,
    [owner, since],
  )
  return found.rows
}
