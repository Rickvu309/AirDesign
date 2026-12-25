import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type Held, cloneDeck } from "./deck-clone.js"
import { withRoom } from "./deck-room.js"

const templateMediaSql =
  "select sha256, key, bytes, view_bytes > 0 as drawn from deck.template_media where template_id = $1 and sha256 = any($2::text[])"

const refused = (refusal: "missing" | "large") => ({ ok: false, refusal }) as const

export async function useTemplate(
  db: Sql,
  parsed: { readonly template: string; readonly name?: string | undefined },
  email: string,
  store: OriginalStore | undefined,
  mint: () => string,
  room?: (bytes: number) => Promise<boolean>,
) {
  const { rows } = await db.query<{ fold: unknown; large: boolean; bytes: number }>(
    `select octet_length(t.published_fold::text) as bytes, octet_length(t.published_fold::text) > $3 as large,
      case when octet_length(t.published_fold::text) <= $3 then t.published_fold end as fold
    from deck.template t
    where t.id = $1 and deck.can_read_template(t.id, $2) and t.published_fold is not null`,
    [parsed.template, email, doom.limits.deckBytes],
  )
  if (rows[0]?.large === true) return refused("large")
  const found = rows[0]
  if (found === undefined) return refused("missing")
  return withRoom(3 * found.bytes, async () => {
    const fold = doom.readFold(found.fold)
    if (fold === undefined) return refused("missing")
    const media = async (assets: readonly string[]) =>
      (await db.query<Held>(templateMediaSql, [parsed.template, assets])).rows
    return cloneDeck(
      db,
      store,
      { fold, media },
      { deck: mint() as DeckId, email, name: parsed.name, ...(room === undefined ? {} : { room }) },
      { used: parsed.template },
    )
  })
}
