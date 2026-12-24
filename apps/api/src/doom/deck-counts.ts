import type { Product } from "@airdesign/doom"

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
export type EditSession = {
  readonly agent: string | null
  readonly shared: boolean
  readonly began: Date
  readonly ended: Date
  readonly count: number
  readonly files: number
}
export type MadeFile = { readonly created: Date; readonly product: Product }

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

const housekeepers = ["airdesign", "line-ends", "deck-name"]

export async function editSessions(db: Sql, owner: string, since: Date, pause: number): Promise<EditSession[]> {
  const found = await db.query<EditSession>(
    `with files as (
       select d.id, exists (select 1 from deck.edit_bytes b where b.deck = d.id and b.account is distinct from $1) as shared
       from deck.doom d where d.owner = $1
     ), edits as (
       select e.deck, f.shared, e.rev, e.landed, coalesce(e.edit #>> '{author,run}', e.rev::text) as run,
         case when e.edit #>> '{author,kind}' = 'agent' then coalesce(
           nullif(max(e.edit #>> '{author,name}') over (partition by e.deck, e.edit #>> '{author,run}'), ''), 'Agent'
         ) end as agent
       from deck.doom_edit e join files f on f.id = e.deck
       where e.landed >= $2 and coalesce(e.edit ->> 'phase', '') <> 'stop'
         and not (e.edit #>> '{author,kind}' = 'person' and e.edit #>> '{author,id}' = any($4::text[]))
     ), begun as (
       select *, (landed - lag(landed) over later > make_interval(secs => $3::float8 / 1000))::int as fresh
       from edits window later as (partition by agent, shared order by landed, deck, rev)
     ), counted as (
       select *, coalesce(sum(fresh) over (partition by agent, shared order by landed, deck, rev), 0) as session from begun
     )
     select agent, shared, min(landed) as began, max(landed) as ended, count(distinct deck)::int as files,
       (case when agent is null then count(*) else count(distinct run) end)::int as count
     from counted group by agent, shared, session`,
    [owner, since, pause, housekeepers],
  )
  return found.rows
}

export async function madeFiles(db: Sql, owner: string, since: Date): Promise<MadeFile[]> {
  const found = await db.query<MadeFile>(
    "select created, product from deck.doom where owner = $1 and created >= $2 order by created",
    [owner, since],
  )
  return found.rows
}
