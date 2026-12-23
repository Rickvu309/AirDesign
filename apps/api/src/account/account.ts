import { createHash, randomBytes, randomInt } from "node:crypto"

import { signLink, type Sender } from "../platform/mail.js"
import { signInMail } from "./sign-in-mail.js"
import { type Sql, withLock } from "../platform/pool.js"
import { mailboxOf, overMailLimit, type MailCap, type MailLimit } from "../platform/mail-limit.js"

type Asker = { readonly known: boolean; readonly proven: boolean }

function signInMailLimit(mailbox: string, source: string | undefined, browser: string, asker: Asker): MailLimit {
  const caps: readonly MailCap[] = asker.proven
    ? [{ column: "mailbox || ' ' || browser", value: `${mailbox} ${browser}`, most: 5, minutes: 15, over: "busy" }]
    : [
        ...(asker.known ? [] : [{ most: 2000, minutes: 60, over: "busy" } as const]),
        { column: "source", value: source, most: 200, minutes: 60, over: "busy" },
        {
          column: "mailbox || ' ' || coalesce(source, '')",
          value: `${mailbox} ${source ?? ""}`,
          most: 5,
          minutes: 15,
          over: "busy",
        },
        { column: "mailbox", value: mailbox, most: 40, minutes: 60, over: "busy" },
      ]
  return { table: "session.sent", time: "issued", keepMinutes: 24 * 60, caps }
}
const askerSql = `
select exists (select 1 from session.account where email = $1) as known,
  exists (select 1 from session.account where email = $1 and $2 = any(browsers)) as proven
`
const rememberSql = `
update session.account set browsers = (array[$2] || array_remove(browsers, $2))[1:20]
where email = $1
`
const firstRunKey = "first account"
const mailLockKey = "sign-in mail"

const reserveSql = `
insert into session.sent (email, code, token, issued, first, browser, mailbox, source)
values ($1, $2, $3, now(), $4, $5, $6, $7)
returning id::text as id
`

const promoteSql = `
with mine as (
  select id, email, code, token, issued, first, browser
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
insert into session.code (email, code, token, issued, misses, first, browser)
select mine.email, mine.code, mine.token, mine.issued, 0, mine.first, mine.browser
from mine
where not exists (select 1 from newer)
on conflict (email) do update
set code = excluded.code, token = excluded.token, issued = excluded.issued, first = excluded.first,
  browser = excluded.browser
`

const makeAccountSql = `
  insert into session.account (email) select email from removed
  on conflict (email) do nothing
  returning email`

const missWindow = "interval '1 day'"
const locked = `(misses >= 10 and missed > now() - ${missWindow})`
const usable = (expires: string) => `issued > now() - make_interval(mins => ${expires})
    and not (first and exists (select 1 from session.account))`
const askedHere = (browser: string) => `(browser is null or coalesce(browser = ${browser}, false))`

const acceptCodeSql = `
with removed as (
  delete from session.code
  where email = $1
    and code = $2
    and not ${locked}
    and ${usable("$4")}
    and ${askedHere("$5")}
  returning email
), fresh as (${makeAccountSql}), issued as (
  insert into session.access (token, email, issued)
  select $3, removed.email, now() from removed
  returning token, email
), missed as (
  update session.code
  set misses = case when missed > now() - ${missWindow} then misses + 1 else 1 end,
    missed = case when missed > now() - ${missWindow} then missed else now() end
  where email = $1
    and not (code = $2 and not ${locked} and ${usable("$4")} and ${askedHere("$5")})
  returning email
)
select issued.email, exists (select 1 from fresh) as created from issued
`

const acceptLinkSql = `
with removed as (
  delete from session.code
  where token = $1
    and ${usable("$3")}
    and ${askedHere("$4")}
  returning email
), fresh as (${makeAccountSql}), issued as (
  insert into session.access (token, email, issued)
  select $2, removed.email, now() from removed
  returning token, email
)
select issued.email, exists (select 1 from fresh) as created from issued
`

const elsewhereSql = `
select exists (select 1 from session.code where token = $1 and ${usable("$2")}) as elsewhere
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

export async function accountMade(db: Sql, email: string): Promise<Date | "-infinity" | null> {
  const { rows } = await db.query<{ created: Date | number }>("select created from session.account where email = $1", [
    email,
  ])
  const created = rows[0]?.created
  if (created === undefined) return null
  return typeof created === "number" ? "-infinity" : created
}

export async function anyAccount(db: Sql): Promise<boolean> {
  const { rows } = await db.query<{ any: boolean }>("select exists (select 1 from session.account) as any")
  return rows[0]?.any === true
}

type MailAsk = {
  readonly email: string
  readonly browser: string
  readonly source: string | undefined
  readonly first: boolean
}

export type Busy = { readonly kind: "busy"; readonly minutes: number }
export type Issued = { readonly kind: "sent"; readonly link: string } | Busy

async function reserve(db: Sql, ask: MailAsk, code: string, token: string): Promise<string | Busy> {
  return withLock(db, mailLockKey, async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [ask.email])
    const mailbox = mailboxOf(ask.email)
    const browser = digest(ask.browser)
    const { rows } = await client.query<Asker>(askerSql, [ask.email, browser])
    const asker = { known: rows[0]?.known === true, proven: rows[0]?.proven === true }
    const over = await overMailLimit(client, signInMailLimit(mailbox, ask.source, browser, asker))
    if (over !== undefined) return { kind: "busy", minutes: over.minutes }
    const stored = await client.query<{ id: string }>(reserveSql, [
      ask.email,
      digest(code),
      digest(token),
      ask.first,
      browser,
      mailbox,
      ask.source ?? null,
    ])
    return stored.rows[0]?.id ?? { kind: "busy", minutes: 1 }
  })
}

export async function issueMail(db: Sql, ask: MailAsk, publicOrigin: string, send: Sender): Promise<Issued> {
  const code = newCode()
  const token = newToken()
  const reserved = await reserve(db, ask, code, token)
  if (typeof reserved !== "string") return reserved
  const { email } = ask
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
  return { kind: "sent", link }
}

export function newBrowser(): string {
  return newToken()
}

type Accepted = { readonly email: string; readonly created: boolean }

async function rememberBrowser(db: Sql, email: string, browser: string | null): Promise<void> {
  if (browser !== null) await db.query(rememberSql, [email, browser])
}

function firstRun<T>(db: Sql, firstRunServer: boolean, run: (client: Sql) => Promise<T>): Promise<T> {
  return firstRunServer ? withLock(db, firstRunKey, run) : run(db)
}

export async function acceptCode(
  db: Sql,
  { email, code, browser }: { readonly email: string; readonly code: string; readonly browser: string | undefined },
  firstRunServer = false,
) {
  const token = newToken()
  const asked = browser === undefined ? null : digest(browser)
  const result = await firstRun(db, firstRunServer, (client) =>
    client.query<Accepted>(acceptCodeSql, [email, digest(code), digest(token), signInMinutes, asked]),
  )
  const accepted = result.rows[0]
  if (accepted === undefined) return undefined
  await rememberBrowser(db, accepted.email, asked)
  return { ...accepted, token }
}

export async function acceptLink(
  db: Sql,
  { link, browser }: { readonly link: string; readonly browser: string | undefined },
  firstRunServer = false,
): Promise<(Accepted & { readonly token: string }) | "elsewhere" | undefined> {
  const token = newToken()
  const asked = browser === undefined ? null : digest(browser)
  const result = await firstRun(db, firstRunServer, (client) =>
    client.query<Accepted>(acceptLinkSql, [digest(link), digest(token), signInMinutes, asked]),
  )
  const accepted = result.rows[0]
  if (accepted !== undefined) {
    await rememberBrowser(db, accepted.email, asked)
    return { ...accepted, token }
  }
  const other = await db.query<{ elsewhere: boolean }>(elsewhereSql, [digest(link), signInMinutes])
  return other.rows[0]?.elsewhere === true ? "elsewhere" : undefined
}

const smokeSessionSql = `
with account as (
  insert into session.account (email) values ($1) on conflict (email) do nothing
)
insert into session.access (token, email, issued) values ($2, $1, now())
`

export const smokeEmail = "smoke@airdesign.app"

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
