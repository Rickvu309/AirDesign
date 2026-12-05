import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import type { PeopleOf } from "./deck-share.js"
import { paintedMedia, shownFold } from "./present-link.js"

type Role = "can-view" | "can-edit"

const guestSql = `select id, link_role as role from deck.doom
where id = $1 and link_access = 'everyone' and trashed is null`

export const guestRefused = { ok: false, refusal: "deck" } as const

async function guestDeck(db: Sql, deck: DeckId) {
  return (await db.query<{ id: DeckId; role: Role }>(guestSql, [deck])).rows[0]
}

export async function guestShow(db: Sql, parsed: { readonly deck: DeckId }, people: PeopleOf) {
  const head = await guestDeck(db, parsed.deck)
  const shown = await shownFold(db, head?.id)
  if (head === undefined || shown === undefined) return guestRefused
  const owner = (await people([shown.owner])).get(shown.owner)?.name || null
  const fold = doom.foldToJson(shown.fold)
  return { ok: true, name: shown.name, owner, role: head.role, rev: Number(shown.fold.rev), fold } as const
}

export async function guestMedia(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly sha256: string },
  store: OriginalStore | undefined,
): Promise<Uint8Array | undefined> {
  return paintedMedia(db, await shownFold(db, (await guestDeck(db, parsed.deck))?.id), parsed.sha256, store)
}
