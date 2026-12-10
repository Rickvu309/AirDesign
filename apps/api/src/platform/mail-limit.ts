import type { Sql } from "./pool.js"

const sameDomain: Readonly<Record<string, string>> = { "googlemail.com": "gmail.com" }

export const publicMailProviders: ReadonlySet<string> = new Set([
  "gmail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "fastmail.com",
])

export function mailboxOf(email: string): string {
  const at = email.lastIndexOf("@")
  const written = email.slice(at + 1).toLowerCase()
  const domain = sameDomain[written] ?? written
  const local = (email.slice(0, at).split("+")[0] ?? "").toLowerCase()
  return `${domain === "gmail.com" ? local.replaceAll(".", "") : local}@${domain}`
}

export type InviteMails = { readonly perAddress: number; readonly perDay: number }

export const hostedInviteMails: InviteMails = { perAddress: 10, perDay: 2000 }

export type MailCap = {
  readonly column?: string
  readonly value?: string | undefined
  readonly most: number
  readonly minutes: number
  readonly over: "quiet" | "busy"
}

export type MailLimit = {
  readonly table: string
  readonly time: string
  readonly keepMinutes: number
  readonly caps: readonly MailCap[]
}

export type OverLimit = { readonly over: "quiet" | "busy"; readonly minutes: number }

export async function overMailLimit(client: Sql, limit: MailLimit): Promise<OverLimit | undefined> {
  const { table, time } = limit
  await client.query(`delete from ${table} where ${time} < now() - make_interval(mins => $1)`, [limit.keepMinutes])
  for (const cap of limit.caps) {
    if (cap.column !== undefined && cap.value === undefined) continue
    const scoped = cap.column === undefined ? "" : `${cap.column} = $3 and `
    const values = cap.column === undefined ? [cap.minutes, cap.most - 1] : [cap.minutes, cap.most - 1, cap.value]
    const { rows } = await client.query<{ minutes: number }>(
      `select greatest(1, ceil(extract(epoch from ${time} + make_interval(mins => $1) - now()) / 60))::int as minutes
       from ${table} where ${scoped}${time} > now() - make_interval(mins => $1)
       order by ${time} desc offset $2 limit 1`,
      values,
    )
    const oldest = rows[0]
    if (oldest !== undefined) return { over: cap.over, minutes: oldest.minutes }
  }
  return undefined
}
