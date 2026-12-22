import { advise, BlockPropertyError, counts } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"
import { type Child, type LayoutFrame, gridFrame, noPadding } from "../../tree/index.js"
import { type Places, type Span, timeColumns } from "./time-columns.js"

const rules = {
  month: fixedFacts.monthsPerMonth,
  quarter: fixedFacts.monthsPerQuarter,
  half: fixedFacts.monthsPerHalfYear,
  year: fixedFacts.monthsPerYear,
  ...counts({ mostPeriods: 12, drawnPeriods: 24 }),
}
export const periods = ["month", "quarter", "half", "year"] as const
type Period = (typeof periods)[number]

const spoken = { month: "months", quarter: "quarters", half: "half-years", year: "years" } as const
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/

export function monthOf(block: string, field: string, date: string): number {
  const found = monthPattern.exec(date.trim())
  if (found === null)
    throw new BlockPropertyError(
      field,
      `${block}: give ${field} dates as a year and month such as 2027-03, not ${JSON.stringify(date)}`,
    )
  return Number(found[1]) * rules.year + Number(found[2]) - 1
}

export function periodName(period: Period, month: number, first: boolean): string {
  const year = String(Math.floor(month / rules.year))
  const within = month % rules.year
  if (period === "year") return year
  const shown = {
    month: monthNames[within]!,
    quarter: `Q${String(within / rules.quarter + 1)}`,
    half: `H${String(within / rules.half + 1)}`,
  }[period]
  return first || within === 0 ? `${shown} ${year}` : shown
}

export function periodsOf(block: string, period: Period, earliest: number, latest: number) {
  const months = rules[period]
  const first = Math.floor(earliest / months) * months
  const count = Math.ceil(latest / months) - first / months
  const longer =
    period === "year"
      ? "Split the plan across slides"
      : `Choose a longer period than ${period}, such as ${period === "month" ? "quarter" : "year"}`
  if (count > rules.drawnPeriods)
    throw new BlockPropertyError(
      "period",
      `${block}: the plan spans ${String(count)} ${spoken[period]}, and their names stop fitting past ${String(rules.drawnPeriods)}. ${longer}, and check the dates.`,
    )
  if (count > rules.mostPeriods)
    advise(
      "period",
      "block-count",
      `the plan spans ${String(count)} ${spoken[period]}, more than the ${String(rules.mostPeriods)} periods that read well. ${longer}.`,
    )
  return { months, first, count, total: count * months }
}

const overlaps = (a: Span, b: Span) => a.from < b.to && b.from < a.to

export function wordsOf(span: Span, months: number, total: number) {
  if (span.to - span.from >= months) return { place: span, align: "left" } as const
  if (span.to + months <= total) return { place: { from: span.to, to: span.to + months }, align: "left" } as const
  if (span.from - months >= 0) return { place: { from: span.from - months, to: span.from }, align: "right" } as const
  return { place: span, align: "left" } as const
}

export function rowsOf<T extends { readonly room: Span }>(
  entries: readonly T[],
  taken: readonly (readonly T[])[] = [],
): readonly (readonly T[])[] {
  const rows = taken.map((row) => [...row])
  for (const entry of entries.toSorted((a, b) => a.room.from - b.room.from)) {
    const free = rows.find((row) => row.every((each) => !overlaps(each.room, entry.room)))
    if (free === undefined) rows.push([entry])
    else free.push(entry)
  }
  return rows
}

export function timeGrid(
  name: string,
  spans: readonly Span[],
  total: number,
  fill: (places: Places) => readonly Child[],
  top: `{${string}}` | 0 = 0,
  ticks: readonly number[] = [],
): LayoutFrame {
  const { columns, places } = timeColumns(spans, total, ticks)
  return gridFrame(
    name,
    { sizing: { w: "fill", h: "hug" }, columns, rows: ["hug"], padding: { ...noPadding, t: top } },
    fill(places),
  )
}

export function periodGrid(name: string, count: number, children: readonly Child[]): LayoutFrame {
  return gridFrame(
    name,
    { sizing: { w: "fill", h: "hug" }, columns: Array.from({ length: count }, () => ({ fr: 1 })), rows: ["hug"] },
    children,
  )
}
