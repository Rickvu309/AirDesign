import { allowance, usage, type Command, type Ledger } from "@airdesign/usage"
import type { Sql } from "../platform/pool.js"
import { mailboxOf } from "./mailbox.js"

const weekLength = 604_800_000
const nano = 1_000_000_000

export type WeekUsage = { readonly used: number; readonly allowed: number | null; readonly resets: string }
export type Stored = Ledger & { readonly monday: number }

export function weekStart(now: number): number {
  const day = new Date(now)
  const back = (day.getUTCDay() + 6) % 7
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - back)
}

export const nextMonday = (now: number): number => weekStart(now) + weekLength

export function weekUsage(ledger: Pick<Stored, "spent" | "monday">, cap: number = allowance): WeekUsage {
  return {
    used: ledger.spent / nano,
    allowed: Number.isFinite(cap) ? cap / nano : null,
    resets: new Date(ledger.monday + weekLength).toISOString(),
  }
}

export type OthersSpent = { readonly mailbox: number; readonly everyone: number }

export async function othersSpent(db: Sql, account: string, now: number): Promise<OthersSpent> {
  const found = await db.query<{ mailbox: string; everyone: string }>(
    `select coalesce(sum(spent + hold) filter (where mailbox = $2), 0) as mailbox,
       coalesce(sum(spent + hold), 0) as everyone
     from session.aira_ledger where email <> $1 and monday >= $3`,
    [account, mailboxOf(account), new Date(weekStart(now))],
  )
  return { mailbox: Number(found.rows[0]?.mailbox ?? 0), everyone: Number(found.rows[0]?.everyone ?? 0) }
}

export async function readUsage(db: Sql, account: string, now: number, cap: number = allowance): Promise<WeekUsage> {
  const found = await db.query<{ spent: string; monday: Date }>(
    "select spent, monday from session.aira_ledger where email = $1",
    [account],
  )
  const row = found.rows[0]
  const current = weekStart(now)
  const shared = (await othersSpent(db, account, now)).mailbox
  if (row === undefined || row.monday.getTime() < current) return weekUsage({ spent: shared, monday: current }, cap)
  return weekUsage({ spent: Number(row.spent) + shared, monday: row.monday.getTime() }, cap)
}

export async function readLedger(db: Sql, account: string, now: number): Promise<Stored> {
  await db.query(
    "insert into session.aira_ledger (email, monday, mailbox) values ($1, $2, $3) on conflict (email) do nothing",
    [account, new Date(weekStart(now)), mailboxOf(account)],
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

export async function writeLedger(db: Sql, account: string, ledger: Stored): Promise<void> {
  await db.query(
    `update session.aira_ledger set spent = $2, hold = $3, turn = $4, week = $5, outside = $6, monday = $7, mailbox = $8
     where email = $1`,
    [
      account,
      ledger.spent,
      ledger.open?.hold ?? 0,
      ledger.open?.turn ?? null,
      ledger.week,
      ledger.outside,
      new Date(ledger.monday),
      mailboxOf(account),
    ],
  )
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
