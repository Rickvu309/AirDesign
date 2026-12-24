import type { AdminWaiting, AdminWaitlist } from "@airdesign/catalog"

import type { AccountRow } from "../account/account-counts.js"
import type { Sql } from "../platform/pool.js"
import { creditsWaiting } from "../usage/usage-counts.js"
import { proWaiting } from "../waitlist/waitlist.js"

export async function waitingBy(db: Sql, email?: string): Promise<Map<string, AdminWaiting[]>> {
  const [pro, credits] = await Promise.all([proWaiting(db, email), creditsWaiting(db, email)])
  const by = new Map<string, AdminWaiting[]>()
  const add = (row: { readonly email: string; readonly joined: Date | null }, list: AdminWaiting["list"]) =>
    by.set(row.email, [...(by.get(row.email) ?? []), { list, joined: row.joined?.toISOString() ?? null }])
  for (const row of pro) add(row, "pro")
  for (const row of credits) add(row, "credits")
  return by
}

function newest(lists: readonly AdminWaiting[]): string {
  return lists.reduce((latest, each) => ((each.joined ?? "") > latest ? (each.joined ?? "") : latest), "")
}

export function waitlistOf(
  waiting: ReadonlyMap<string, AdminWaiting[]>,
  accounts: readonly AccountRow[],
  team: ReadonlySet<string>,
  hideTeam: boolean,
): AdminWaitlist {
  const names = new Map(accounts.map((account) => [account.email, account.name.slice(0, 200)]))
  const rows = [...waiting].map(([email, lists]) => {
    const name = names.get(email)
    return { email, account: name === undefined ? null : { name }, team: team.has(email.toLowerCase()), lists }
  })
  return {
    waiting: rows
      .filter((row) => !hideTeam || !row.team)
      .sort((a, b) => newest(b.lists).localeCompare(newest(a.lists)) || a.email.localeCompare(b.email))
      .slice(0, 5_000),
    hidden: rows.filter((row) => row.team).length,
  }
}
