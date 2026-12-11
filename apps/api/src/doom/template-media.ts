import type { StoredPicture } from "@airdesign/catalog"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { namedBytes, shownMedia } from "./media.js"

const templateMediaReadSql = `
select m.key from deck.template_media m
join deck.template t on t.id = m.template_id
where m.template_id = $1 and m.sha256 = $2 and t.published_fold is not null and deck.can_read_template(t.id, $3)`

export async function templateMediaBytes(
  db: Sql,
  parsed: { readonly template: string; readonly sha256: StoredPicture },
  email: string,
  store: OriginalStore | undefined,
): Promise<Uint8Array | undefined> {
  if (store === undefined) return undefined
  const key = (await db.query<{ key: string }>(templateMediaReadSql, [parsed.template, parsed.sha256, email])).rows[0]
    ?.key
  return key === undefined ? undefined : shownMedia(namedBytes(await store.read(key), parsed.sha256, store))
}
