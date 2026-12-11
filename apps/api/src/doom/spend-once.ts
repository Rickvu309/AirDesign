import { readDeckId } from "@airdesign/catalog"

import type { Sql } from "../platform/pool.js"
import { editorSql } from "./deck-access.js"
import { editDoom } from "./doom-deck.js"
import { startAuthor } from "./doom-start.js"
import { byPerson } from "./edit-by.js"

const onceRunSql = `
select edit -> 'author' ->> 'run' as run from deck.doom_edit
join deck.doom on deck.doom.id = deck.doom_edit.deck
where ${editorSql("deck.doom.id", "$1")} and deck.doom_edit.deck = $2 and deck.doom_edit.once = $3`

export async function spendOnce(db: Sql, email: string, deck: string, once: string): Promise<string | undefined> {
  const named = readDeckId(deck)
  if (named.ok)
    await editDoom(db, { deck: named.deck, edit: { once, author: startAuthor, writes: [] } }, byPerson(email))
  return (await db.query<{ run: string | null }>(onceRunSql, [email, deck, once])).rows[0]?.run ?? undefined
}
