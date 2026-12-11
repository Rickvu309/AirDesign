import type { AccountLimits } from "../platform/account-limits.js"
import type { Sql } from "../platform/pool.js"

export const accountEditsSql = (account: string) => `(select coalesce(sum(o.stored::numeric * b.bytes / t.total), 0)
  from deck.edit_bytes b
  join deck.doom o on o.id = b.deck
  cross join lateral (select sum(a.bytes) as total from deck.edit_bytes a where a.deck = b.deck) t
  where b.account = ${account} and t.total > 0)`

export const othersSql = (deck: string) => `(select coalesce(${deck}.stored::numeric
    * sum(b.bytes) filter (where b.account is distinct from ${deck}.owner) / nullif(sum(b.bytes), 0), 0)
  from deck.edit_bytes b where b.deck = ${deck}.id)`

export const accountStoredSql = (account: string) => `(
  ${accountEditsSql(account)}
  + (select coalesce(sum(m.bytes + m.view_bytes), 0) from deck.media m where m.account = ${account})
  + (select coalesce(sum(m.bytes + m.view_bytes), 0) from deck.template_media m join deck.template t on t.id = m.template_id
     where t.owner = ${account})
  + (select coalesce(sum(coalesce(pg_column_size(t.published_fold), 0) + coalesce(pg_column_size(t.preview_fold), 0)), 0)
     from deck.template t where t.owner = ${account})
)`

export const chargedSql = (from: string, account: string, bytes: string) => `charged as (
  insert into deck.edit_bytes (deck, account, bytes) select id, ${account}, ${bytes} from ${from}
  on conflict (deck, account) do update set bytes = deck.edit_bytes.bytes + excluded.bytes
)`

const roomSql = `select (select count(*) from deck.doom where owner = $1) as decks, ${accountStoredSql("$1")} as stored`

async function room(db: Sql, email: string, limits: AccountLimits, bytes: number, decks: boolean) {
  if (!(decks && Number.isFinite(limits.decks)) && !Number.isFinite(limits.stored)) return true
  const found = (await db.query<{ decks: string; stored: string }>(roomSql, [email])).rows[0]
  const stored = Number(found?.stored ?? 0)
  const fits = bytes === 0 ? stored < limits.stored : stored + bytes <= limits.stored
  return (!decks || Number(found?.decks ?? 0) < limits.decks) && fits
}

export const roomForDeck = (db: Sql, email: string, limits: AccountLimits, bytes = 0): Promise<boolean> =>
  room(db, email, limits, bytes, true)

export const roomForCopies = (db: Sql, email: string, limits: AccountLimits, bytes: number): Promise<boolean> =>
  room(db, email, limits, bytes, false)
