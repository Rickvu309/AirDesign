import type { Sql } from "../platform/pool.js"
import { nextMonday, othersSpent, type OthersSpent, type Stored } from "../usage/aira-ledger.js"
import { mailboxOf } from "../usage/mailbox.js"
import { ceilingOf, type AiraLimits } from "./aira-limits.js"

const ceilingText =
  "Aira has spent this server's weekly limit for everyone. It opens again on Monday, or ask the person who runs this server to raise AIRA_WEEKLY_CEILING."

export async function sharedSpend(client: Sql, account: string, now: number): Promise<OthersSpent> {
  await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`aira-mailbox:${mailboxOf(account)}`])
  return othersSpent(client, account, now)
}

export function pastCeiling(
  settings: { readonly limits?: AiraLimits } | undefined,
  reserved: Stored,
  others: OthersSpent,
  now: number,
): { readonly text: string; readonly retryAfter: number } | undefined {
  if (reserved.spent + (reserved.open?.hold ?? 0) + others.everyone <= ceilingOf(settings)) return undefined
  return { text: ceilingText, retryAfter: Math.ceil((nextMonday(now) - now) / 1_000) }
}
