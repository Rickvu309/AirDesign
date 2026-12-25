import type { DeckId, StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import type { PeopleOf } from "./deck-share.js"
import type { Sent } from "./media.js"
import { paintedMedia, type ShownHead, shownFold } from "./present-link.js"

type Role = "can-view" | "can-edit"

const guestSql = `select id, rev, created, link_role as role from deck.doom
where id = $1 and link_access = 'everyone' and trashed is null`

export const guestRefused = { ok: false, refusal: "deck" } as const

async function guestDeck(db: Sql, deck: DeckId) {
  return (await db.query<ShownHead & { role: Role }>(guestSql, [deck])).rows[0]
}

export async function guestShow(db: Sql, parsed: { readonly deck: DeckId }, people: PeopleOf) {
  const head = await guestDeck(db, parsed.deck)
  const shown = await shownFold(db, head)
  if (shown === "large") return { ok: false, refusal: "large" } as const
  if (head === undefined || shown === undefined) return guestRefused
  const owner = (await people([shown.owner])).get(shown.owner)?.name || null
  const fold = doom.foldToJson(shown.fold)
  return { ok: true, name: shown.name, owner, role: head.role, rev: Number(shown.fold.rev), fold } as const
}

export async function guestMedia(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly sha256: StoredPicture },
  store: OriginalStore | undefined,
  stores: number,
): Promise<Sent> {
  return paintedMedia(db, await guestDeck(db, parsed.deck), parsed.sha256, store, stores)
}
