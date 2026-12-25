import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { viewKeys } from "./picture-view.js"

const drawnSql = `
select key from deck.media where key = any($1::text[]) and view_bytes > 0
union all
select key from deck.template_media where key = any($1::text[]) and view_bytes > 0`

export async function viewCopier(db: Sql, sources: readonly { readonly key: string }[]) {
  const { rows } = await db.query<{ key: string }>(drawnSql, [sources.map(({ key }) => key)])
  const drawn = new Set(rows.map(({ key }) => key))
  return async (store: OriginalStore, from: string, to: string): Promise<number> => {
    if (!drawn.has(from)) return 0
    const into = viewKeys(to)
    let bytes = 0
    for (const [at, view] of viewKeys(from).entries())
      if (await store.copy(view, into[at]!)) bytes += (await store.size(into[at]!)) ?? 0
    return bytes
  }
}
