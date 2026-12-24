import type { AdminFigure, AdminPeriod } from "@airdesign/catalog"

const day = 86_400_000

export type Period = {
  readonly days: AdminPeriod
  readonly from: number
  readonly before: { readonly from: number; readonly to: number }
}

type Happened = { readonly who: string; readonly at: number; readonly amount: number }

export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10)

export function weekStart(now: number): number {
  const at = new Date(now)
  return Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - ((at.getUTCDay() + 6) % 7))
}

export function periodOf(now: number, days: AdminPeriod): Period {
  const from = Math.floor(now / day) * day - (days - 1) * day
  return { days, from, before: { from: from - days * day, to: now - days * day } }
}

const barDays = (period: Period) => (period.days === 90 ? 7 : 1)

export function barsOf(period: Period, rows: readonly Happened[]) {
  const size = barDays(period)
  const count = Math.ceil(period.days / size)
  const end = period.from + period.days * day
  const bars = Array.from({ length: count }, (_, at) => ({
    from: Math.max(period.from, end - (count - at) * size * day),
    to: end - (count - at - 1) * size * day - day,
    who: new Set<string>(),
    amount: 0,
  }))
  for (const row of rows) {
    const bar = bars[count - 1 - Math.floor((end - 1 - row.at) / (size * day))]
    if (row.at < period.from || bar === undefined) continue
    bar.who.add(row.who)
    bar.amount += row.amount
  }
  return bars
}

const peopleIn = (rows: readonly Happened[]) => new Set(rows.map((row) => row.who)).size
const amountIn = (rows: readonly Happened[]) => rows.reduce((sum, row) => sum + row.amount, 0)

export function figureOf(
  period: Period,
  rows: readonly Happened[],
  counts: "people" | "amounts",
  recordedBefore: boolean,
): AdminFigure {
  const total = counts === "people" ? peopleIn : amountIn
  const now = rows.filter((row) => row.at >= period.from)
  const before = rows.filter((row) => row.at >= period.before.from && row.at < period.before.to)
  return {
    value: total(now),
    before: recordedBefore ? total(before) : null,
    people: Math.min(peopleIn(now), peopleIn(before)),
    line: barsOf(period, now).map((bar) => (counts === "people" ? bar.who.size : bar.amount)),
  }
}
