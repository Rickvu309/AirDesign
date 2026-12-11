import type { Sql } from "../platform/pool.js"
import { othersSpent, type OthersSpent, type Stored } from "../usage/aira-ledger.js"
import { mailboxOf } from "../usage/mailbox.js"
import { capOf, ceilingOf, newcomerCeilingOf, type AiraLimits } from "./aira-limits.js"

export async function sharedSpend(client: Sql, account: string, now: number): Promise<OthersSpent> {
  await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`aira-mailbox:${mailboxOf(account)}`])
  return othersSpent(client, account, now)
}

type Settings = { readonly limits?: AiraLimits } | undefined

function pastCeiling(settings: Settings, reserved: Stored, others: OthersSpent): "ceiling" | "newcomers" | undefined {
  const own = reserved.spent + (reserved.open?.hold ?? 0)
  if (own + others.everyone > ceilingOf(settings)) return "ceiling"
  if (others.newcomer && own + others.newcomers > newcomerCeilingOf(settings)) return "newcomers"
  return undefined
}

export function ceilingRefusal(
  settings: Settings,
  reserved: Stored,
  ledger: Stored,
  others: OthersSpent,
): { readonly refusal: "allowance" | "newcomers"; readonly ledger: Stored } | undefined {
  const past = pastCeiling(settings, reserved, others)
  if (past === undefined) return undefined
  const shown = ledger.spent + others.mailbox
  if (past === "newcomers") return { refusal: "newcomers", ledger: { ...ledger, spent: shown } }
  const full = Number.isFinite(capOf(settings)) ? capOf(settings) : 0
  return { refusal: "allowance", ledger: { ...ledger, spent: Math.max(shown, full) } }
}
