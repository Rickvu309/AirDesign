import type { DeckId } from "@airdesign/catalog"

import type { Sql } from "../platform/pool.js"

export type DeckRole = "owner" | "can-edit" | "can-view"

export const editorSql = (deck: string, email: string) => `deck.deck_role(${deck}, ${email}) in ('owner', 'can-edit')`

export const mayEdit = (role: DeckRole | null | undefined): boolean => role === "owner" || role === "can-edit"

export async function deckRole(db: Sql, deck: DeckId, email: string): Promise<DeckRole | undefined> {
  const { rows } = await db.query<{ role: DeckRole | null }>("select deck.deck_role($1, $2) as role", [deck, email])
  return rows[0]?.role ?? undefined
}

export async function canEditDeck(db: Sql, email: string, deck: DeckId): Promise<boolean> {
  return mayEdit(await deckRole(db, deck, email))
}
