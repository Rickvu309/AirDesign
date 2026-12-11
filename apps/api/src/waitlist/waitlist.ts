import { createHash, randomBytes } from "node:crypto"

import { overMailLimit, type MailLimit } from "../platform/mail-limit.js"
import { type Sql, withLock } from "../platform/pool.js"

export const waitlistCaps = { perVisitor: 5, unvouched: 60, everyone: 1000, minutes: 60 } as const

function joinLimit(source: string | undefined): MailLimit {
  const { perVisitor, unvouched, everyone, minutes } = waitlistCaps
  return {
    table: "session.waitlist_ask",
    time: "asked",
    keepMinutes: minutes,
    caps: [
      { column: "source", value: source, most: perVisitor, minutes, over: "busy" },
      { column: "source", value: source === undefined ? "" : undefined, most: unvouched, minutes, over: "busy" },
      { most: everyone, minutes, over: "busy" },
    ],
  }
}

function leaveKey(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

export type Joined = { readonly token: string } | { readonly minutes: number }

export async function joinWaitlist(db: Sql, email: string, source: string | undefined): Promise<Joined> {
  const token = randomBytes(32).toString("base64url")
  return withLock(db, "pro waitlist", async (client) => {
    const over = await overMailLimit(client, joinLimit(source))
    if (over !== undefined) return { minutes: over.minutes }
    await client.query("insert into session.waitlist_ask (source) values ($1)", [source ?? ""])
    await client.query("insert into session.waitlist (leave, email) values ($1, $2)", [leaveKey(token), email])
    return { token }
  })
}

export async function leaveWaitlist(db: Sql, token: string): Promise<boolean> {
  const left = await db.query("delete from session.waitlist where leave = $1", [leaveKey(token)])
  return (left.rowCount ?? 0) > 0
}

function shown(text: string): string {
  return text.replace(/[^\x20-\x7e]/g, (character) => `\\u{${(character.codePointAt(0) ?? 0).toString(16)}}`)
}

const countSql = "select count(distinct email)::int as people, count(*)::int as joins from session.waitlist"
const addressSql = `
select email, to_char(min(joined) at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as joined
from session.waitlist group by email order by min(joined), email`

export async function waitlistReport(db: Sql, addresses: boolean, write: (line: string) => void): Promise<void> {
  const counted = await db.query<{ people: number; joins: number }>(countSql)
  const { people = 0, joins = 0 } = counted.rows[0] ?? {}
  write(`${String(people)} ${people === 1 ? "address" : "addresses"} on the Pro waitlist (${String(joins)} joins).`)
  if (!addresses) return
  const listed = await db.query<{ email: string; joined: string }>(addressSql)
  for (const row of listed.rows) write(`${row.joined} UTC  ${shown(row.email)}`)
}
