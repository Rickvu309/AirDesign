import type { Sql } from "../platform/pool.js"
import { othersSpent, type OthersSpent, type Stored } from "../usage/aira-ledger.js"
import { mailboxOf } from "../usage/mailbox.js"
import { ceilingOf, type AiraLimits } from "./aira-limits.js"

export async function sharedSpend(client: Sql, account: string, now: number): Promise<OthersSpent> {
  await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`aira-mailbox:${mailboxOf(account)}`])
  return othersSpent(client, account, now)
}

export function pastCeiling(
  settings: { readonly limits?: AiraLimits } | undefined,
  reserved: Stored,
  others: OthersSpent,
): boolean {
  return reserved.spent + (reserved.open?.hold ?? 0) + others.everyone > ceilingOf(settings)
}
