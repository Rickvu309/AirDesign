import { type DeckId, type DoomRefusal, readDeckId } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"

import type { Sql } from "../platform/pool.js"

const listSql = `
select id, name, rev, product, copied_from, (extract(epoch from created) * 1000000)::bigint::text as made from deck.doom
where owner = $1 and trashed is null
  and ($2::bigint is null or ((extract(epoch from created) * 1000000)::bigint, id) < ($2::bigint, $3::text))
order by created desc, id desc
limit $4`

const cursorShape = /^(\d{1,16})_([A-Za-z0-9_-]{1,64})$/

export async function listDoom(
  db: Sql,
  email: string,
  after: string | undefined,
  limit: number,
): Promise<
  | {
      readonly ok: true
      readonly decks: readonly {
        readonly deck: DeckId
        readonly name: string
        readonly product: doom.Product
        readonly rev: number
        readonly copiedFrom?: string
      }[]
      readonly next?: string
    }
  | DoomRefusal
> {
  const cursor = after === undefined ? [null, null] : cursorShape.exec(after)?.slice(1)
  if (cursor === undefined) return { ok: false, refusal: "cursor" }
  const found = (
    await db.query<{
      id: string
      name: string
      product: doom.Product
      rev: number
      copied_from: string | null
      made: string
    }>(listSql, [email, ...cursor, limit + 1])
  ).rows
  const decks = found.slice(0, limit).flatMap((row) => {
    const id = readDeckId(row.id)
    return id.ok
      ? [
          {
            deck: id.deck,
            name: row.name,
            product: row.product,
            rev: row.rev,
            ...(row.copied_from === null ? {} : { copiedFrom: row.copied_from }),
          },
        ]
      : []
  })
  const last = found.length > limit ? found[limit - 1] : undefined
  return { ok: true, decks, ...(last === undefined ? {} : { next: `${last.made}_${last.id}` }) }
}
