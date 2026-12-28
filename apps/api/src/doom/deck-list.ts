import type { DeckId } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"

import type { Sql } from "../platform/pool.js"

type Listed = {
  readonly deck: DeckId
  readonly name: string
  readonly edited: string
  readonly created: string
  readonly starred: boolean
  readonly product: Product
  readonly size?: { readonly w: number; readonly h: number }
  readonly copiedFrom?: string
  readonly doom: { readonly rev: number }
}

type ListedTrash = Listed & { readonly trashed: string }

type ListRow = {
  readonly id: string
  readonly name: string
  readonly edited: Date
  readonly created: Date
  readonly trashed: Date | null
  readonly starred: boolean
  readonly product: Product
  readonly width: number | null
  readonly height: number | null
  readonly copied_from: string | null
  readonly rev: number
}

type Refusal = "owner"

function deletedDoomSql(doomed: string): string {
  return `
with doomed as (
  delete from deck.doom where ${doomed} returning id, owner
),
media_queued as (
  insert into deck.original_delete (key, owner, expires)
  select media.key, doomed.owner, now() + interval '15 minutes' from deck.media join doomed on media.deck = doomed.id
  on conflict (key) do nothing
),
media_removed as (
  delete from deck.media using doomed where deck.media.deck = doomed.id
),
templates_queued as (
  insert into deck.original_delete (key, owner, expires)
  select kept.key, doomed.owner, now() + interval '15 minutes'
  from deck.template_media kept join deck.template t on t.id = kept.template_id join doomed on t.deck = doomed.id
  on conflict (key) do nothing
),
templates_removed as (
  delete from deck.template using doomed where deck.template.deck = doomed.id
)
select id from doomed
`
}

const expireSql = deletedDoomSql("owner = $1 and trashed < now() - interval '30 days'")

const deleteSql = deletedDoomSql("owner = $1 and id = any($2::text[]) and trashed is not null")

const listSql = `
select doom.id, name, edited, created, trashed, starred, product, rev, copied_from,
  (root.node #>> '{size,w}')::float8 as width, (root.node #>> '{size,h}')::float8 as height
from deck.doom left join deck.doom_node root on root.deck = doom.id and root.type = 'deck'
where owner = $1 and product = any($2::text[])
order by edited desc, created desc, doom.id
`

const starSql = "update deck.doom set starred = $3 where id = $1 and owner = $2 returning starred"

const trashSql = `
with trashed as (
  update deck.doom set trashed = coalesce(trashed, now())
  where id = $1 and owner = $2
  returning id, rev, trashed
)
select id, trashed, pg_notify('deck', id || ':' || rev::text) as notified from trashed
`

const restoreSql = "update deck.doom set trashed = null where id = $1 and owner = $2 returning id"

const missed = { ok: false, refusal: "owner" } as const

function listed(row: ListRow): Listed {
  return {
    deck: row.id as DeckId,
    name: row.name,
    edited: row.edited.toISOString(),
    created: row.created.toISOString(),
    starred: row.starred,
    product: row.product,
    ...(row.width === null || row.height === null ? {} : { size: { w: row.width, h: row.height } }),
    ...(row.copied_from === null ? {} : { copiedFrom: row.copied_from }),
    doom: { rev: row.rev },
  }
}

export async function listDecks(
  db: Sql,
  email: string,
  products: readonly Product[],
  videos = false,
): Promise<{
  readonly ok: true
  readonly account: { readonly email: string; readonly videos?: true }
  readonly decks: Listed[]
  readonly trash: ListedTrash[]
}> {
  await db.query(expireSql, [email])
  const result = await db.query<ListRow>(listSql, [email, products])
  const decks: Listed[] = []
  const trash: ListedTrash[] = []
  for (const row of result.rows) {
    if (row.trashed === null) decks.push(listed(row))
    else trash.push({ ...listed(row), trashed: row.trashed.toISOString() })
  }
  return { ok: true, account: { email, ...(videos ? { videos } : {}) }, decks, trash }
}

export async function starDeck(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly starred: boolean },
  email: string,
): Promise<
  | { readonly ok: true; readonly deck: DeckId; readonly starred: boolean }
  | { readonly ok: false; readonly refusal: Refusal }
> {
  const row = (await db.query<{ starred: boolean }>(starSql, [parsed.deck, email, parsed.starred])).rows[0]
  return row === undefined ? missed : { ok: true, deck: parsed.deck, starred: row.starred }
}

export async function trashDeck(
  db: Sql,
  parsed: { readonly deck: DeckId },
  email: string,
): Promise<
  | { readonly ok: true; readonly deck: DeckId; readonly trashed: string }
  | { readonly ok: false; readonly refusal: Refusal }
> {
  const row = (await db.query<{ trashed: Date }>(trashSql, [parsed.deck, email])).rows[0]
  return row === undefined ? missed : { ok: true, deck: parsed.deck, trashed: row.trashed.toISOString() }
}

export async function restoreDeck(
  db: Sql,
  parsed: { readonly deck: DeckId },
  email: string,
): Promise<{ readonly ok: true; readonly deck: DeckId } | { readonly ok: false; readonly refusal: Refusal }> {
  const row = (await db.query(restoreSql, [parsed.deck, email])).rows[0]
  return row === undefined ? missed : { ok: true, deck: parsed.deck }
}

export async function deleteDecks(
  db: Sql,
  parsed: { readonly decks: readonly DeckId[] },
  email: string,
): Promise<{ readonly ok: true; readonly deleted: string[] }> {
  const gone = new Set((await db.query<{ id: string }>(deleteSql, [email, parsed.decks])).rows.map((row) => row.id))
  return { ok: true, deleted: parsed.decks.filter((deck) => gone.has(deck)) }
}
