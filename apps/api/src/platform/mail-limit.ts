import type { Sql } from "./pool.js"

const sameDomain: Readonly<Record<string, string>> = { "googlemail.com": "gmail.com" }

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

export async function overMailLimit(client: Sql, limit: MailLimit): Promise<"quiet" | "busy" | undefined> {
  const { table, time } = limit
  await client.query(`delete from ${table} where ${time} < now() - make_interval(mins => $1)`, [limit.keepMinutes])
  for (const cap of limit.caps) {
    if (cap.column !== undefined && cap.value === undefined) continue
    const scoped = cap.column === undefined ? "" : `${cap.column} = $2 and `
    const values = cap.column === undefined ? [cap.minutes] : [cap.minutes, cap.value]
    const { rows } = await client.query<{ count: number }>(
      `select count(*)::int as count from ${table} where ${scoped}${time} > now() - make_interval(mins => $1)`,
      values,
    )
    if ((rows[0]?.count ?? 0) >= cap.most) return cap.over
  }
  return undefined
}
