import type { Sql } from "../platform/pool.js"

export type DeckTotals = {
  readonly owner: string
  readonly decks: number
  readonly made: number
  readonly slides: number
  readonly edited: Date | null
}
export type OwnerDay = { readonly owner: string; readonly day: string; readonly first: Date; readonly last: Date }
export type DeckStart = { readonly owner: string; readonly created: Date }
export type DeckRecords = { readonly decks: boolean; readonly edits: boolean }
export type EditDay = { readonly day: string; readonly agent: string | null; readonly count: number }
export type DeckDay = { readonly day: string; readonly count: number }

export async function deckTotals(db: Sql, owner?: string): Promise<DeckTotals[]> {
  const found = await db.query<DeckTotals>(
    `select owner, count(*) filter (where trashed is null)::int as decks,
       count(*)::int as made,
       coalesce(sum(slides) filter (where trashed is null), 0)::int as slides,
       max(edited) as edited
     from deck.doom where $1::text is null or owner = $1 group by owner`,
    [owner ?? null],
  )
  return found.rows
}

export async function ownerDays(db: Sql, first: Date, owner?: string): Promise<OwnerDay[]> {
  const found = await db.query<OwnerDay>(
    `select d.owner, to_char(e.landed at time zone 'UTC', 'YYYY-MM-DD') as day,
       min(e.landed) as first, max(e.landed) as last
     from deck.doom_edit e join deck.doom d on d.id = e.deck
     where e.landed >= $1 and ($2::text is null or d.owner = $2) group by 1, 2`,
    [first, owner ?? null],
  )
  return found.rows
}

export async function deckStarts(db: Sql, first: Date): Promise<DeckStart[]> {
  const found = await db.query<DeckStart>("select owner, created from deck.doom where created >= $1", [first])
  return found.rows
}

export async function deckRecords(db: Sql, by: Date): Promise<DeckRecords> {
  const found = await db.query<DeckRecords>(
    `select exists (select 1 from deck.doom where created <= $1) as decks,
       exists (select 1 from deck.doom_edit where landed <= $1) as edits`,
    [by],
  )
  return found.rows[0] ?? { decks: false, edits: false }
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
