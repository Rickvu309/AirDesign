import { templateLimits, type DeckId } from "@airdesign/catalog"

import type { Sql } from "../platform/pool.js"
import { type DeckRole, deckRole } from "./deck-access.js"

export type Person = { readonly name: string; readonly handle: string }
export type PeopleOf = (emails: readonly string[]) => Promise<ReadonlyMap<string, Person>>

type Invitee = "can-view" | "can-edit"
type Refused = { readonly ok: false; readonly refusal: "deck" | "owner" | "field" | "limit" }

const refused = (refusal: Refused["refusal"]): Refused => ({ ok: false, refusal })

const headSql = "select owner, link_access, link_role from deck.doom where id = $1"
const sharesSql = "select email, role, invited_at from deck.deck_share where deck_id = $1 order by invited_at, email"
const shareSql = `
insert into deck.deck_share (deck_id, email, role)
select $1, $2, $3 where (select count(*) from deck.deck_share where deck_id = $1) < $4
  or exists (select 1 from deck.deck_share where deck_id = $1 and email = $2)
on conflict (deck_id, email) do update set role = excluded.role
returning email`
const linkSql = "update deck.doom set link_access = $3, link_role = $4 where id = $1 and owner = $2 returning id"
const sharedSql = `
select d.id, d.name, d.edited, deck.deck_role(d.id, $1) as role
from deck.deck_share s join deck.doom d on d.id = s.deck_id
where s.email = $1 and d.owner <> $1 and d.trashed is null
order by d.edited desc, d.id desc
limit 200`

type Head = { readonly owner: string; readonly link_access: "restricted" | "everyone"; readonly link_role: Invitee }
type Share = { readonly email: string; readonly role: Invitee; readonly invited_at: Date }

async function headOf(db: Sql, deck: DeckId): Promise<Head | undefined> {
  return (await db.query<Head>(headSql, [deck])).rows[0]
}

async function ownedHead(db: Sql, deck: DeckId, email: string): Promise<Head | Refused> {
  const head = await headOf(db, deck)
  if (head === undefined) return refused("deck")
  return head.owner === email ? head : refused("owner")
}

export async function deckPeople(db: Sql, parsed: { readonly deck: DeckId }, email: string, people: PeopleOf) {
  const role = await deckRole(db, parsed.deck, email)
  const head = await headOf(db, parsed.deck)
  if (head === undefined) return refused("deck")
  if (role === undefined) return refused("owner")
  const shares = (await db.query<Share>(sharesSql, [parsed.deck])).rows
  const known = await people([head.owner, ...shares.map((share) => share.email)])
  const owner = role === "owner"
  return {
    ok: true,
    deck: parsed.deck,
    role,
    link: { access: head.link_access, role: head.link_role },
    people: [
      { role: "owner" as DeckRole, name: known.get(head.owner)?.name ?? null, ...(owner ? { email: head.owner } : {}) },
      ...shares.map((share) => ({
        role: share.role as DeckRole,
        name: known.get(share.email)?.name ?? null,
        ...(owner ? { email: share.email, invitedAt: share.invited_at.toISOString() } : {}),
      })),
    ],
  } as const
}

export async function shareDeck(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly email: string; readonly role: Invitee },
  email: string,
  people: PeopleOf,
) {
  const head = await ownedHead(db, parsed.deck, email)
  if ("ok" in head) return head
  if (parsed.email === email) return refused("field")
  const placed = await db.query(shareSql, [parsed.deck, parsed.email, parsed.role, templateLimits.people])
  if (placed.rows.length === 0) return refused("limit")
  return deckPeople(db, parsed, email, people)
}

export async function unshareDeck(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly email: string },
  email: string,
  people: PeopleOf,
) {
  const head = await ownedHead(db, parsed.deck, email)
  if ("ok" in head) return head
  await db.query("delete from deck.deck_share where deck_id = $1 and email = $2", [parsed.deck, parsed.email])
  return deckPeople(db, parsed, email, people)
}

export async function linkDeck(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly access: "restricted" | "everyone"; readonly role: Invitee },
  email: string,
  people: PeopleOf,
) {
  const head = await ownedHead(db, parsed.deck, email)
  if ("ok" in head) return head
  await db.query(linkSql, [parsed.deck, email, parsed.access, parsed.role])
  return deckPeople(db, parsed, email, people)
}

export async function sharedDecks(db: Sql, email: string) {
  const { rows } = await db.query<{ id: DeckId; name: string; edited: Date; role: Invitee }>(sharedSql, [email])
  return {
    ok: true,
    decks: rows.map((row) => ({ deck: row.id, name: row.name, edited: row.edited.toISOString(), role: row.role })),
  } as const
}
