import { stampedFormat, type DeckId } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"

import { StreamedJson } from "./streamed-json.js"
import { inTransaction, type Sql } from "../platform/pool.js"
import type { DeckRole } from "./deck-access.js"
import { withRoom } from "./deck-room.js"
import { openDoom } from "./doom-deck.js"

const rowsAtOnce = 200

const onces = (asked: boolean) =>
  asked
    ? `coalesce((select jsonb_object_agg(e.once, e.rev) from deck.doom_edit e
  where e.deck = s.id and (e.once = any($3::text[]) or e.rev > $4::integer)), '{}'::jsonb)`
    : "coalesce((select jsonb_object_agg(e.once, e.rev) from deck.doom_edit e where e.deck = s.id), '{}'::jsonb)"

const headSql = (asked: boolean) => `
select s.rev, s.trashed is not null as trashed, deck.deck_role(s.id, $2) as role, s.runs, ${onces(asked)} as onces
from deck.doom s where s.id = $1`

const sizeSql = `select coalesce(s.size, (select sum(deck.row_bytes(r.node, r.revs)) from deck.doom_node r where r.deck = s.id), 0)::bigint::text as size
from deck.doom s where s.id = $1`

const goneSql = `with recursive gone(id) as (
  select g.id from deck.doom_node g
  where g.deck = $1 and (g.node -> 'parent') = 'null'::jsonb and not (g.id = any($2::text[]))
  union
  select c.id from deck.doom_node c join gone on c.deck = $1 and (c.node -> 'parent' ->> 'id') = gone.id
) select id from gone`

const rowsSql = (
  column: "node" | "revs",
) => `select id, octet_length(id) as width, ${column} as value from deck.doom_node
where deck = $1 and (octet_length(id), id collate "C") > ($2::integer, $3::text collate "C")
order by octet_length(id), id collate "C" limit $4`

type Head = {
  readonly rev: number
  readonly trashed: boolean
  readonly role: DeckRole | null
  readonly runs: unknown
  readonly onces: unknown
}

type Asked = {
  readonly deck: DeckId
  readonly trashed?: true | undefined
  readonly onces?: readonly string[] | undefined
  readonly after?: number | undefined
  readonly held?: readonly string[] | undefined
}

export async function storedBytes(db: Sql, deck: DeckId): Promise<number> {
  return Number((await db.query<{ size: string }>(sizeSql, [deck])).rows[0]?.size ?? 0)
}

async function* keyed(db: Sql, deck: DeckId, column: "node" | "revs", gone: ReadonlySet<string>) {
  let after: readonly [number, string] = [0, ""]
  let first = true
  for (;;) {
    const { rows } = await db.query<{ id: string; width: number; value: unknown }>(rowsSql(column), [
      deck,
      ...after,
      rowsAtOnce,
    ])
    const pieces = rows.flatMap((row) => {
      if (gone.has(row.id)) return []
      const piece = `${first ? "" : ","}${JSON.stringify(row.id)}:${JSON.stringify(row.value)}`
      first = false
      return [piece]
    })
    if (pieces.length > 0) yield pieces.join("")
    const last = rows.at(-1)
    if (last === undefined || rows.length < rowsAtOnce) return
    after = [last.width, last.id]
  }
}

export async function openedDoom(db: Sql, asked: Asked, email: string) {
  const size = await storedBytes(db, asked.deck)
  if (size > limits.deckBytes) return withRoom(size, () => streamedOpen(db, asked, email))
  return withRoom(size, () => openDoom(db, asked, email))
}

export async function openedWhole(db: Sql, asked: Asked, email: string) {
  const size = await storedBytes(db, asked.deck)
  if (size > limits.deckBytes) return { ok: false, refusal: "large" } as const
  return withRoom(size, () => openDoom(db, asked, email))
}

export async function streamedOpen(
  db: Sql,
  asked: Asked,
  email: string,
): Promise<StreamedJson | { readonly ok: false; readonly refusal: "deck" | "owner" }> {
  const read = await inTransaction(db, (client) => snapshot(client, asked, email))
  if (!Array.isArray(read)) return read
  return new StreamedJson(async function* () {
    for (let at = 0; at < read.length; at += 1) {
      const piece = read[at]!
      read[at] = ""
      yield piece
    }
  })
}

async function snapshot(
  db: Sql,
  asked: Asked,
  email: string,
): Promise<string[] | { readonly ok: false; readonly refusal: "deck" | "owner" }> {
  await db.query("set transaction isolation level repeatable read, read only")
  const named = asked.onces !== undefined || asked.after !== undefined
  const params = named ? [asked.deck, email, asked.onces ?? [], asked.after ?? null] : [asked.deck, email]
  const head = (await db.query<Head>(headSql(named), params)).rows[0]
  if (head === undefined) return { ok: false, refusal: "deck" }
  if (head.role === null) return { ok: false, refusal: "owner" }
  if (head.trashed !== (asked.trashed === true) || (head.trashed && head.role !== "owner"))
    return { ok: false, refusal: "deck" }
  const gone =
    asked.held === undefined
      ? new Set<string>()
      : new Set((await db.query<{ id: string }>(goneSql, [asked.deck, asked.held])).rows.map((row) => row.id))
  const { deck } = asked
  const pieces = [
    `{"ok":true,"deck":${JSON.stringify(deck)},"rev":${String(head.rev)},"fold":{"rev":${String(head.rev)},"revs":{`,
  ]
  for await (const piece of keyed(db, deck, "revs", gone)) pieces.push(piece)
  pieces.push(`},"runs":${JSON.stringify(head.runs)},"nodes":{`)
  for await (const piece of keyed(db, deck, "node", gone)) pieces.push(piece)
  pieces.push(
    `},"onces":${JSON.stringify(head.onces)}},"role":${JSON.stringify(head.role)},"format":${String(stampedFormat)}}`,
  )
  return pieces
}
