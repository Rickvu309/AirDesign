import { templateLimits, type DeckId } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"

import {
  mailboxOf,
  overMailLimit,
  publicMailProviders,
  type InviteMails,
  type MailLimit,
} from "../platform/mail-limit.js"
import { type Sql, withLock } from "../platform/pool.js"
import { type DeckRole, deckRole } from "./deck-access.js"

export type Person = { readonly name: string; readonly handle: string }
export type PeopleOf = (emails: readonly string[]) => Promise<ReadonlyMap<string, Person>>
type Invite = {
  readonly kind: "deck" | "template"
  readonly product: Product
  readonly id: string
  readonly by: string
  readonly name: string
}

export type Tell = {
  readonly caps: InviteMails
  readonly mail: (to: string, invite: Invite) => Promise<void>
}

type Invitee = "can-view" | "can-edit"

const perSender = 50
const perCompany = 500
const day = 24 * 60

function inviteLimit(sender: string, mailbox: string, caps: InviteMails): MailLimit {
  const domain = sender.slice(sender.lastIndexOf("@") + 1)
  return {
    table: "deck.invite_mail",
    time: "sent_at",
    keepMinutes: day,
    caps: [
      { most: caps.perDay, minutes: day, over: "busy" },
      { column: "mailbox", value: mailbox, most: caps.perAddress, minutes: day, over: "quiet" },
      { column: "sender", value: sender, most: perSender, minutes: day, over: "quiet" },
      {
        column: "split_part(sender, '@', 2)",
        value: publicMailProviders.has(domain) ? undefined : domain,
        most: perCompany,
        minutes: day,
        over: "quiet",
      },
    ],
  }
}

const inviteMailSql = `
insert into deck.invite_mail (owner, target, email, mailbox, sender)
select $1, $2, $3, $4, $5
where not exists (
    select 1 from deck.invite_mail where target = $2 and email = $3 and sent_at > now() - interval '24 hours'
  )
returning email`

export async function inviteOnce(db: Sql, owner: string, to: string, invite: Invite, tell: Tell) {
  const target = `${invite.kind}:${invite.id}`
  const mailbox = mailboxOf(to)
  const sender = mailboxOf(owner)
  const logged = await withLock(db, "invite-mail", async (client) => {
    if ((await overMailLimit(client, inviteLimit(sender, mailbox, tell.caps))) !== undefined) return 0
    return (await client.query(inviteMailSql, [owner, target, to, mailbox, sender])).rows.length
  })
  if (logged === 0) return { invite: "held" } as const
  await tell.mail(to, invite)
  return { invite: "sent" } as const
}
type Refused = { readonly ok: false; readonly refusal: "deck" | "owner" | "field" | "limit" }

const refused = (refusal: Refused["refusal"]): Refused => ({ ok: false, refusal })

const headSql = "select owner, name, product, link_access, link_role, present_token from deck.doom where id = $1"
const sharesSql = "select email, role, invited_at from deck.deck_share where deck_id = $1 order by invited_at, email"
const shareSql = `
insert into deck.deck_share (deck_id, email, role)
select $1, $2, $3 where (select count(*) from deck.deck_share where deck_id = $1) < $4
  or exists (select 1 from deck.deck_share where deck_id = $1 and email = $2)
on conflict (deck_id, email) do update set role = excluded.role
returning email, xmax = 0 as fresh`
const wakeSql = "select pg_notify('deck', id || ':' || rev::text) from deck.doom where id = $1"
const linkSql = "update deck.doom set link_access = $3, link_role = $4 where id = $1 and owner = $2 returning id"
const sharedSql = `
select d.id, d.name, d.product, d.edited, deck.deck_role(d.id, $1) as role
from deck.deck_share s join deck.doom d on d.id = s.deck_id
where s.email = $1 and d.owner <> $1 and d.trashed is null and d.product = any($2::text[])
order by d.edited desc, d.id desc
limit 200`

type Head = {
  readonly owner: string
  readonly name: string
  readonly product: Product
  readonly link_access: "restricted" | "everyone"
  readonly link_role: Invitee
  readonly present_token: string | null
}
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
    ...(owner ? { present: head.present_token } : {}),
  } as const
}

export async function shareDeck(
  db: Sql,
  parsed: { readonly deck: DeckId; readonly email: string; readonly role: Invitee },
  email: string,
  people: PeopleOf,
  tell: Tell,
) {
  const head = await ownedHead(db, parsed.deck, email)
  if ("ok" in head) return head
  if (parsed.email === email) return refused("field")
  const placed = await withLock(db, `deck-share:${parsed.deck}`, (client) =>
    client.query<{ fresh: boolean }>(shareSql, [parsed.deck, parsed.email, parsed.role, templateLimits.people]),
  )
  const row = placed.rows[0]
  if (row === undefined) return refused("limit")
  await db.query(wakeSql, [parsed.deck])
  const answer = await deckPeople(db, parsed, email, people)
  if (!row.fresh || !answer.ok) return answer
  const by = (await people([email])).get(email)?.name ?? ""
  const invite = { kind: "deck", product: head.product, id: parsed.deck, by, name: head.name } as const
  const sent = await inviteOnce(db, email, parsed.email, invite, tell)
  return { ...answer, ...sent }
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
  await db.query(wakeSql, [parsed.deck])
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
  await db.query(wakeSql, [parsed.deck])
  return deckPeople(db, parsed, email, people)
}

export async function sharedDecks(db: Sql, email: string, products: readonly Product[]) {
  const { rows } = await db.query<{ id: DeckId; name: string; edited: Date; role: Invitee; product: Product }>(
    sharedSql,
    [email, products],
  )
  return {
    ok: true,
    decks: rows.map((row) => ({
      deck: row.id,
      name: row.name,
      product: row.product,
      edited: row.edited.toISOString(),
      role: row.role,
    })),
  } as const
}
