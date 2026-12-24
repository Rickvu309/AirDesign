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

type Joined = { readonly token: string } | { readonly minutes: number }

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

export async function proWaiting(db: Sql, email?: string) {
  const found = await db.query<{ readonly email: string; readonly joined: Date; readonly joins: number }>(
    `select email, min(joined) as joined, count(*)::int as joins from session.waitlist
     where $1::text is null or email = $1 group by email order by min(joined), email`,
    [email ?? null],
  )
  return found.rows
}

export async function waitlistReport(db: Sql, addresses: boolean, write: (line: string) => void): Promise<void> {
  const rows = await proWaiting(db)
  const joins = rows.reduce((sum, row) => sum + row.joins, 0)
  const people = rows.length === 1 ? "1 address" : `${String(rows.length)} addresses`
  write(`${people} on the Pro waitlist (${String(joins)} joins).`)
  for (const row of addresses ? rows : [])
    write(`${row.joined.toISOString().slice(0, 16).replace("T", " ")} UTC  ${shown(row.email)}`)
}
