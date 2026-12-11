import { type Charge, chargeOf } from "@airdesign/usage"

import { type Sql, withLock } from "../platform/pool.js"
import { applied, readLedger, turnOver, weekUsage, writeLedger } from "../usage/aira-ledger.js"
import { autoResetCredits } from "../usage/credits.js"
import { type AiraLimits, capOf } from "./aira-limits.js"
import { ceilingRefusal, sharedSpend } from "./shared-spend.js"

type Limits = { readonly limits?: AiraLimits } | undefined

const unpriced = { write5m: 0, write1h: 0, read: 0, search: 0, searchOn: false, usOnly: false } as const

export const askedTokens = (input: number, output: number): Charge => ({ input, output, ...unpriced })

export async function roomToAsk(
  db: Sql,
  settings: Limits,
  account: string,
  now: number,
  most: Charge,
  once: string,
): Promise<{ readonly ok: true } | { readonly ok: false; readonly resets: string }> {
  return withLock(db, account, async (client) => {
    const stored = await readLedger(client, account, now)
    const others = await sharedSpend(client, account, now)
    const cap = Math.max(0, capOf(settings) - others.mailbox)
    const turned = turnOver(stored, now)
    const fits = (spent: number) => spent + (turned.open?.hold ?? 0) + chargeOf(most) <= cap
    const reset =
      !fits(turned.spent) &&
      turned.spent > 0 &&
      fits(0) &&
      (await autoResetCredits(client, account, now, `auto_${once}`))
    const ledger = reset ? { ...turned, spent: 0 } : turned
    if (ledger !== stored) await writeLedger(client, account, ledger)
    const room =
      fits(ledger.spent) &&
      ceilingRefusal(settings, { ...ledger, spent: ledger.spent + chargeOf(most) }, ledger, others) === undefined
    return room ? { ok: true } : { ok: false, resets: weekUsage(ledger, cap).resets }
  })
}

export async function chargeAsked(db: Sql, settings: Limits, account: string, now: number, asked: Charge) {
  await withLock(db, account, async (client) => {
    const stored = await readLedger(client, account, now)
    const others = await sharedSpend(client, account, now)
    const cap = Math.max(0, capOf(settings) - others.mailbox)
    await writeLedger(client, account, applied(turnOver(stored, now), { command: "charge", ...asked }, cap).ledger)
  })
}
