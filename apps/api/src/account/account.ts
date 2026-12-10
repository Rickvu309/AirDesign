import { createHash, randomBytes, randomInt } from "node:crypto"

import { signLink, type Sender } from "../platform/mail.js"
import { signInMail } from "./sign-in-mail.js"
import { type Sql, withLock } from "../platform/pool.js"

const reserveSql = `
with recent as (
  select count(*)::int as total
  from session.sent
  where email = $1 and issued > now() - interval '15 minutes'
), allowed as (
  select $1::text as email
  where (select total from recent) < 5
), sent as (
  insert into session.sent (email, code, token, issued, first)
  select allowed.email, $2, $3, now(), $4
  from allowed
  returning id
)
select id::text as id from sent
`

const promoteSql = `
with mine as (
  select id, email, code, token, issued, first
  from session.sent
  where id = $1::bigint
), newer as (
  select sent.id
  from session.sent sent
  join mine on sent.email = mine.email and sent.id > mine.id
  where sent.delivered
), marked as (
  update session.sent
  set delivered = true
  where id = $1::bigint and not exists (select 1 from newer)
)
insert into session.code (email, code, token, issued, misses, first)
select mine.email, mine.code, mine.token, mine.issued, 0, mine.first
from mine
where not exists (select 1 from newer)
on conflict (email) do update
set code = excluded.code, token = excluded.token, issued = excluded.issued, misses = 0, first = excluded.first
`

const makeAccountSql = `
  insert into session.account (email) select email from removed
  on conflict (email) do nothing
  returning email`

const acceptCodeSql = `
with removed as (
  delete from session.code
  where email = $1
    and code = $2
    and misses < 10
    and issued > now() - make_interval(mins => $4)
    and not (first and exists (select 1 from session.account))
  returning email
), fresh as (${makeAccountSql}), issued as (
  insert into session.access (token, email, issued)
  select $3, removed.email, now() from removed
  returning token, email
), missed as (
  update session.code
  set misses = misses + 1
  where email = $1
    and (
      code <> $2
      or misses >= 10
      or issued <= now() - make_interval(mins => $4)
      or (first and exists (select 1 from session.account))
    )
  returning email
)
select issued.email, exists (select 1 from fresh) as created from issued
`

const acceptLinkSql = `
with removed as (
  delete from session.code
  where token = $1
    and issued > now() - make_interval(mins => $3)
    and not (first and exists (select 1 from session.account))
  returning email
), fresh as (${makeAccountSql}), issued as (
  insert into session.access (token, email, issued)
  select $2, removed.email, now() from removed
  returning token, email
)
select issued.email, exists (select 1 from fresh) as created from issued
`

export const signInMinutes = 15

function newToken(): string {
  return randomBytes(32).toString("base64url")
}

function newCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0")
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

async function dropSend(db: Sql, email: string, id: string): Promise<void> {
  await withLock(db, email, async (client) => {
    await client.query("delete from session.sent where id = $1::bigint", [id])
  })
}

export async function anyAccount(db: Sql): Promise<boolean> {
  const { rows } = await db.query<{ any: boolean }>("select exists (select 1 from session.account) as any")
  return rows[0]?.any === true
}

export async function issueMail(
  db: Sql,
  email: string,
  publicOrigin: string,
  send: Sender,
  first = false,
): Promise<string | undefined> {
  const code = newCode()
  const token = newToken()
  const reserved = await withLock(db, email, async (client) => {
    const stored = await client.query<{ id: string }>(reserveSql, [email, digest(code), digest(token), first])
    return stored.rows[0]?.id
  })
  if (reserved === undefined) return undefined
  const link = signLink(publicOrigin, token)
  try {
    await send({ to: email, ...signInMail({ link, code, minutes: signInMinutes }) })
  } catch (error) {
    await dropSend(db, email, reserved)
    throw error
  }
  await withLock(db, email, async (client) => {
    await client.query(promoteSql, [reserved])
  })
  return link
}

type Accepted = { readonly email: string; readonly created: boolean }

const firstRunKey = "first account"

function firstRun<T>(db: Sql, firstRunServer: boolean, run: (client: Sql) => Promise<T>): Promise<T> {
  return firstRunServer ? withLock(db, firstRunKey, run) : run(db)
}

export async function acceptCode(db: Sql, email: string, code: string, firstRunServer = false) {
  const token = newToken()
  const result = await firstRun(db, firstRunServer, (client) =>
    client.query<Accepted>(acceptCodeSql, [email, digest(code), digest(token), signInMinutes]),
  )
  const accepted = result.rows[0]
  return accepted === undefined ? undefined : { ...accepted, token }
}

export async function acceptLink(db: Sql, linkToken: string, firstRunServer = false) {
  const token = newToken()
  const result = await firstRun(db, firstRunServer, (client) =>
    client.query<Accepted>(acceptLinkSql, [digest(linkToken), digest(token), signInMinutes]),
  )
  const accepted = result.rows[0]
  return accepted === undefined ? undefined : { ...accepted, token }
}

const smokeSessionSql = `
with account as (
  insert into session.account (email) values ($1) on conflict (email) do nothing
)
insert into session.access (token, email, issued) values ($2, $1, now())
`

export async function openSmokeSession(db: Sql, email: string): Promise<string> {
  const token = newToken()
  await db.query(smokeSessionSql, [email, digest(token)])
  return token
}

export type Access = { readonly email: string; readonly device: string }

export async function findAccess(db: Sql, token: string): Promise<Access | undefined> {
  const result = await db.query<Access>(
    `select access.email, account.device
     from session.access access
     join session.account account on account.email = access.email
     where access.token = $1 and access.issued > now() - interval '30 days'`,
    [digest(token)],
  )
  return result.rows[0]
}

export async function deleteAccess(db: Sql, token: string): Promise<void> {
  await db.query("delete from session.access where token = $1", [digest(token)])
}

export async function accountPeople(
  db: Sql,
  emails: readonly string[],
): Promise<ReadonlyMap<string, { readonly name: string; readonly handle: string }>> {
  const { rows } = await db.query<{ email: string; name: string | null; handle: string }>(
    "select email, name, handle from session.account where email = any($1::text[])",
    [[...new Set(emails)]],
  )
  return new Map(rows.map((row) => [row.email, { name: row.name ?? "", handle: row.handle }]))
}
