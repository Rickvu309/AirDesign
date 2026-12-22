import { advise, BlockPropertyError, counts } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"

const rules = {
  year: fixedFacts.monthsPerYear,
  quarter: fixedFacts.monthsPerQuarter,
  half: fixedFacts.monthsPerHalfYear,
  ...counts({ mostPeriods: 12, drawnPeriods: 20 }),
}
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const datePattern = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export type Day = { readonly at: number; readonly words: string }
export type Dated = { readonly start: Day; readonly end: Day }

export function dateOf(block: string, field: string, date: string, what: string) {
  const found = datePattern.exec(date.trim())
  const [year, month, day] = found === null ? [] : found.slice(1).map(Number)
  if (year === undefined || month === undefined || day === undefined || day > daysIn(year, month - 1))
    throw new BlockPropertyError(
      field,
      `${block}: ${JSON.stringify(what)} is dated ${JSON.stringify(date)}; give a day such as 2027-03-15`,
    )
  return { year, month, day }
}

export function dayOf(field: string, date: string, what: string): Dated {
  const { year, month, day } = dateOf("gantt", field, date, what)
  const index = year * rules.year + month - 1
  const days = daysIn(year, month - 1)
  const words = `${String(day)} ${monthNames[month - 1]!}`
  return { start: { at: index + (day - 1) / days, words }, end: { at: index + day / days, words } }
}

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

type Calendar = {
  readonly first: number
  readonly total: number
  readonly months: number
  readonly count: number
}

export function calendarOf(earliest: number, latest: number): Calendar {
  const fits = (months: number) => {
    const first = Math.floor(earliest / months) * months
    const count = Math.ceil(latest / months) - first / months
    return { first, total: count * months, months, count }
  }
  const monthly = fits(1)
  if (monthly.count <= rules.mostPeriods) return monthly
  const quarterly = fits(rules.quarter)
  if (quarterly.count <= rules.mostPeriods) return quarterly
  advise(
    "tasks",
    "block-count",
    `the plan spans ${String(quarterly.count)} quarters, more than the ${String(rules.mostPeriods)} a Gantt reads well with. Split the plan by phase across slides, or roll the tasks up into a roadmap.`,
  )
  if (quarterly.count <= rules.drawnPeriods) return quarterly
  const halves = fits(rules.half)
  if (halves.count <= rules.drawnPeriods) return halves
  throw new BlockPropertyError(
    "tasks",
    `gantt: the plan spans ${String(halves.count)} half-years, and their names stop fitting past ${String(rules.drawnPeriods)}. Check the dates, or split the plan by phase across slides.`,
  )
}

export function periodName({ first, months }: Calendar, at: number): string {
  const within = (first + at * months) % rules.year
  if (months === 1) return monthNames[within]!
  return `${months === rules.half ? "H" : "Q"}${String(within / months + 1)}`
}

export function yearsOf({ first, total }: Calendar) {
  const from = Math.floor(first / rules.year)
  const to = Math.floor((first + total - 1) / rules.year)
  return Array.from({ length: to - from + 1 }, (_, at) => {
    const year = from + at
    return {
      year: String(year),
      span: {
        from: Math.max(first, year * rules.year) - first,
        to: Math.min(first + total, (year + 1) * rules.year) - first,
      },
    }
  })
}
