import type { StoredPicture } from "@airdesign/catalog"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { accountStoredSql } from "./account-room.js"
import { namedBytes, type Sent } from "./media.js"
import { type ViewSize, viewOf } from "./picture-view.js"

const chargeSql = `
update deck.template_media drawn set view_bytes = greatest(drawn.view_bytes + $2, 0)
from deck.template maker
where maker.id = drawn.template_id and drawn.key = $1
  and ($2 <= 0 or not drawn.fits or ${accountStoredSql("maker.owner")} + $2 <= $3::float8)
returning drawn.key`

const templateMediaReadSql = `
select m.key, t.owner, m.fits, m.film is not null as film from deck.template_media m
join deck.template t on t.id = m.template_id
where m.template_id = $1 and m.sha256 = $2 and t.published_fold is not null and deck.can_read_template(t.id, $3)`

export async function templateMediaBytes(
  db: Sql,
  parsed: { readonly template: string; readonly sha256: StoredPicture },
  email: string,
  store: OriginalStore | undefined,
  stores: number,
  size: ViewSize = "full",
): Promise<Sent> {
  if (store === undefined) return undefined
  const row = (
    await db.query<{ key: string; owner: string; fits: boolean; film: boolean }>(templateMediaReadSql, [
      parsed.template,
      parsed.sha256,
      email,
    ])
  ).rows[0]
  if (row?.film === true) return store.download(row.key)
  const stored = row === undefined ? undefined : namedBytes(await store.read(row.key), parsed.sha256, store)
  return row === undefined || stored === undefined
    ? undefined
    : viewOf(stored, {
        key: row.key,
        store,
        lane: row.owner,
        size,
        fresh: row.fits,
        charge: async (bytes) => (await db.query(chargeSql, [row.key, bytes, stores])).rows.length > 0,
      })
}
