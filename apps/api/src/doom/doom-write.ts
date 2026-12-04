import type { DeckId } from "@airdesign/catalog"
import { rev, type Rev } from "@airdesign/doom"

import { inTransaction, type Sql } from "../platform/pool.js"
import { editorSql } from "./deck-access.js"

export function withDoomWrite<T>(db: Sql, deck: DeckId, email: string, write: (client: Sql) => Promise<T>): Promise<T> {
  return inTransaction(db, async (client) => {
    await client.query(
      `select id from deck.doom where id = $1 and ${editorSql("id", "$2")} and trashed is null for update`,
      [deck, email],
    )
    return write(client)
  })
}

export async function runUndoRevs(db: Sql, deck: DeckId, email: string, agent: string): Promise<ReadonlySet<Rev>> {
  const { rows } = await db.query<{ rev: number }>(
    `select e.rev from deck.doom_edit e join deck.doom d on e.deck = d.id
      where d.id = $1 and ${editorSql("d.id", "$2")}
        and e.edit -> 'runUndo' ->> 'run' is not null
        and e.edit -> 'author' ->> 'kind' = 'agent' and e.edit -> 'author' ->> 'id' = $3
        and e.edit -> 'runUndo' -> 'undone' = 'true'::jsonb`,
    [deck, email, agent],
  )
  return new Set(rows.map((row) => rev(row.rev)))
}
