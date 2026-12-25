import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { cloneDeck, mediaOf } from "./deck-clone.js"
import { withRoom } from "./deck-room.js"
import { openDoom } from "./doom-deck.js"
import { storedBytes } from "./streamed-open.js"

type Refusal = "missing" | "images" | "large" | "payload" | "storage" | "limit"
type Copied = { readonly ok: true; readonly fresh: boolean } | { readonly ok: false; readonly refusal: Refusal }

const refused = (refusal: Refusal): Copied => ({ ok: false, refusal })

const heldSql = `select id, trashed is null as live from deck.doom where id = any($1::text[]) and owner = $2`

export async function copyDeck(
  db: Sql,
  asked: { readonly from: DeckId; readonly to: DeckId; readonly name?: string | undefined },
  email: string,
  store: OriginalStore | undefined,
  by: { readonly read: () => Promise<void>; readonly room: (bytes: number) => Promise<boolean> },
): Promise<Copied> {
  const { from, to, name } = asked
  const { rows } = await db.query<{ id: string; live: boolean }>(heldSql, [[from, to], email])
  if (rows.some(({ id }) => id === to)) return { ok: true, fresh: false }
  if (!rows.some(({ id, live }) => id === from && live)) return refused("missing")
  const size = await storedBytes(db, from)
  if (size > doom.limits.deckBytes) return refused("large")
  return withRoom(3 * size, async () => {
    const opened = await openDoom(db, { deck: from, onces: [] }, email)
    if (!opened.ok || opened.role !== "owner") return refused("missing")
    const fold = doom.readFold(opened.fold)
    if (fold === undefined || doom.deepestLayer(fold) > doom.limits.depth) return refused("payload")
    await by.read()
    const cloned = await cloneDeck(
      db,
      store,
      { fold, media: mediaOf(db, from) },
      { deck: to, email, name, room: by.room },
      { copied: from },
    )
    if (cloned.ok || cloned.refusal === "present") return { ok: true, fresh: cloned.ok }
    return refused(cloned.refusal === "missing" ? "images" : cloned.refusal)
  })
}
