import { createHash } from "node:crypto"

import { allowance, usage, type Command, type Ledger } from "@airdesign/usage"
import { accountMade } from "../account/account.js"
import type { Sql } from "../platform/pool.js"
import { mailboxOf } from "./mailbox.js"

const weekLength = 604_800_000
const nano = 1_000_000_000

export type WeekUsage = { readonly used: number; readonly allowed: number | null; readonly resets: string }
export type Stored = Ledger & { readonly monday: number }

function weekStart(now: number): number {
  const day = new Date(now)
  const back = (day.getUTCDay() + 6) % 7
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - back)
}

export function weekUsage(ledger: Pick<Stored, "spent" | "monday">, cap: number = allowance): WeekUsage {
  return {
    used: ledger.spent / nano,
    allowed: Number.isFinite(cap) ? cap / nano : null,
    resets: new Date(ledger.monday + weekLength).toISOString(),
  }
}

export type OthersSpent = {
  readonly mailbox: number
  readonly everyone: number
  readonly newcomers: number
  readonly kept: number
  readonly newcomer: boolean
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

export async function othersSpent(db: Sql, account: string, now: number): Promise<OthersSpent> {
  await db.query("delete from session.aira_spend where monday < $1", [new Date(weekStart(now))])
  const found = await db.query<{
    mailbox: string
    everyone: string
    newcomers: string
    kept: string
    newcomer: boolean
  }>(
    `select coalesce(sum(spent) filter (where who <> $1 and box = $2), 0) as mailbox,
       coalesce(sum(spent) filter (where who <> $1), 0) as everyone,
       coalesce(sum(spent) filter (where who <> $1 and since > $4), 0) as newcomers,
       coalesce(sum(spent) filter (where who = $1), 0) as kept,
       coalesce(least($5::timestamptz, min(since) filter (where box = $2)) > $4, true) as newcomer
     from session.aira_spend where monday >= $3`,
    [
      digest(account),
      digest(mailboxOf(account)),
      new Date(weekStart(now)),
      new Date(now - weekLength),
      await accountMade(db, account),
    ],
  )
  const row = found.rows[0]
  return {
    mailbox: Number(row?.mailbox ?? 0),
    everyone: Number(row?.everyone ?? 0),
    newcomers: Number(row?.newcomers ?? 0),
    kept: Number(row?.kept ?? 0),
    newcomer: row?.newcomer ?? true,
  }
}

export async function readUsage(db: Sql, account: string, now: number, cap: number = allowance): Promise<WeekUsage> {
  const found = await db.query<{ spent: string; monday: Date }>(
    "select spent, monday from session.aira_ledger where email = $1",
    [account],
  )
  const row = found.rows[0]
  const current = weekStart(now)
  const others = await othersSpent(db, account, now)
  if (row === undefined) return weekUsage({ spent: others.kept + others.mailbox, monday: current }, cap)
  if (row.monday.getTime() < current) return weekUsage({ spent: others.mailbox, monday: current }, cap)
  return weekUsage({ spent: Number(row.spent) + others.mailbox, monday: row.monday.getTime() }, cap)
}

export async function readLedger(db: Sql, account: string, now: number): Promise<Stored> {
  await db.query(
    `insert into session.aira_ledger (email, monday, mailbox, spent)
     select $1, $2, $3, coalesce((select spent from session.aira_spend where monday = $2 and who = $4), 0)
     on conflict (email) do nothing`,
    [account, new Date(weekStart(now)), mailboxOf(account), digest(account)],
  )
  const found = await db.query<{
    spent: string
    hold: string
    turn: string | null
    week: number
    outside: number
    monday: Date
  }>("select spent, hold, turn, week, outside, monday from session.aira_ledger where email = $1", [account])
  const row = found.rows[0]
  if (row === undefined) throw new Error("ledger")
  return {
    spent: Number(row.spent),
    open: row.turn === null ? null : { turn: row.turn, hold: Number(row.hold) },
    week: row.week,
    outside: row.outside,
    monday: row.monday.getTime(),
  }
}

const writeSql = `
with written as (
  update session.aira_ledger set spent = $2, hold = $3, turn = $4, week = $5, outside = $6, monday = $7, mailbox = $8
  where email = $1
  returning email
), kept as (
  insert into session.aira_spend (monday, who, box, spent, since)
  select $7, $9, $10, $2 + $3,
    coalesce(least($11::timestamptz, (select min(since) from session.aira_spend where box = $10 and monday >= $7)), $7)
  from written
  on conflict (monday, who) do update set box = excluded.box, spent = excluded.spent,
    since = least(session.aira_spend.since, excluded.since)
)
delete from session.aira_spend where monday < $7 and exists (select 1 from written)
`

export async function writeLedger(db: Sql, account: string, ledger: Stored): Promise<void> {
  const mailbox = mailboxOf(account)
  await db.query(writeSql, [
    account,
    ledger.spent,
    ledger.open?.hold ?? 0,
    ledger.open?.turn ?? null,
    ledger.week,
    ledger.outside,
    new Date(ledger.monday),
    mailbox,
    digest(account),
    digest(mailbox),
    await accountMade(db, account),
  ])
}

export function applied(
  ledger: Stored,
  command: Command,
  cap: number = allowance,
): { readonly accepted: boolean; readonly ledger: Stored } {
  const result = usage(ledger, command, cap)
  return { accepted: result.accepted, ledger: { ...result.ledger, monday: ledger.monday } }
}

export function turnOver(ledger: Stored, now: number): Stored {
  const current = weekStart(now)
  if (current <= ledger.monday) return ledger
  const reset = applied(ledger, { command: "monday" })
  if (!reset.accepted) return ledger
  return { ...reset.ledger, monday: current }
}
