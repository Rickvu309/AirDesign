import type { StoredPicture } from "@airdesign/catalog"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { namedBytes } from "./media.js"
import { type ViewSize, viewOf } from "./picture-view.js"

const templateMediaReadSql = `
select m.key, t.owner from deck.template_media m
join deck.template t on t.id = m.template_id
where m.template_id = $1 and m.sha256 = $2 and t.published_fold is not null and deck.can_read_template(t.id, $3)`

export async function templateMediaBytes(
  db: Sql,
  parsed: { readonly template: string; readonly sha256: StoredPicture },
  email: string,
  store: OriginalStore | undefined,
  size: ViewSize = "full",
): Promise<Uint8Array | undefined | "busy"> {
  if (store === undefined) return undefined
  const row = (
    await db.query<{ key: string; owner: string }>(templateMediaReadSql, [parsed.template, parsed.sha256, email])
  ).rows[0]
  const stored = row === undefined ? undefined : namedBytes(await store.read(row.key), parsed.sha256, store)
  return row === undefined || stored === undefined
    ? undefined
    : viewOf(stored, { key: row.key, store, lane: row.owner, size })
}
