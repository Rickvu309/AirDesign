import type { AccountLimits } from "../platform/account-limits.js"
import type { Sql } from "../platform/pool.js"

export const accountEditsSql = (owner: string) =>
  `(select coalesce(sum(o.stored), 0) from deck.doom o where o.owner = ${owner})`

export const accountStoredSql = (owner: string) => `(
  ${accountEditsSql(owner)}
  + (select coalesce(sum(m.bytes), 0) from deck.media m join deck.doom o on o.id = m.deck where o.owner = ${owner})
)`

const roomSql = `select (select count(*) from deck.doom where owner = $1) as decks, ${accountStoredSql("$1")} as stored`

export async function roomForDeck(db: Sql, email: string, limits: AccountLimits): Promise<boolean> {
  if (!Number.isFinite(limits.decks) && !Number.isFinite(limits.stored)) return true
  const found = (await db.query<{ decks: string; stored: string }>(roomSql, [email])).rows[0]
  return Number(found?.decks ?? 0) < limits.decks && Number(found?.stored ?? 0) < limits.stored
}
