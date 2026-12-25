import type { OriginalStore } from "../platform/original-store.js"
import { type Sql, inTransaction } from "../platform/pool.js"
import { viewKeys } from "./picture-view.js"

type Queued = { readonly key: string; readonly expired: boolean; readonly held: boolean; readonly arriving: boolean }

const together = 8

const lockSql = `
with locked as (
  select key from deck.original_delete where key = any($1::text[]) order by key for update
)
update deck.original_delete queued
set attempted = now(), arriving = queued.arriving and queued.expires > now() and not $2
from locked where queued.key = locked.key
returning queued.key, queued.arriving, expires <= now() as expired,
  exists (select 1 from deck.media held where held.key = queued.key)
  or exists (select 1 from deck.template_media kept where kept.key = queued.key) as held`

async function attempt(store: OriginalStore, row: Queued): Promise<boolean> {
  if (row.arriving) return false
  if (row.held) return true
  try {
    await Promise.all([row.key, ...viewKeys(row.key)].map((key) => store.delete(key)))
  } catch {
    process.stderr.write("api original delete failed: storage\n")
    return false
  }
  return row.expired
}

async function drainSome(db: Sql, store: OriginalStore, keys: readonly string[], leaving: boolean): Promise<void> {
  await inTransaction(db, async (client) => {
    const locked = (await client.query<Queued>(lockSql, [keys, leaving])).rows
    const settled = await Promise.all(locked.map(async (row) => ((await attempt(store, row)) ? [row.key] : [])))
    const done = settled.flat()
    if (done.length > 0) await client.query("delete from deck.original_delete where key = any($1::text[])", [done])
  })
}

const exportsFolder = "exports/"
const exportKept = "17 minutes"

export async function queueExport(db: Sql, name: string, owner: string): Promise<string> {
  const key = `${exportsFolder}${name}`
  await db.query("insert into deck.original_delete (key, owner, expires) values ($1, $2, now() + $3::interval)", [
    key,
    owner,
    exportKept,
  ])
  return key
}

export async function drainOriginals(
  db: Sql,
  store: OriginalStore | undefined,
  options: { readonly owner?: string; readonly batch?: number } = {},
): Promise<void> {
  if (store === undefined) return
  const result = await db.query<{ key: string }>(
    `select key from deck.original_delete
     where ($1::text is null or owner = $1) and (expires <= now() or not (starts_with(key, $3) or (arriving and $1::text is null)))
     order by attempted, key limit $2`,
    [options.owner ?? null, options.batch ?? 100, exportsFolder],
  )
  const keys = result.rows.map((row) => row.key)
  for (let start = 0; start < keys.length; start += together)
    await drainSome(db, store, keys.slice(start, start + together), options.owner !== undefined)
}
