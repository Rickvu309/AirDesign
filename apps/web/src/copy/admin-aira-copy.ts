import { adminDate, adminMoney, adminPlural } from "./admin-copy"

const seconds = new Intl.NumberFormat("en", { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 })
const monthName = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" })
const axisDollars = new Intl.NumberFormat("en", { style: "currency", currency: "USD", maximumFractionDigits: 2 })
const wholeAxisDollars = new Intl.NumberFormat("en", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

export const adminAiraCopy = {
  aira: "Aira",
  failed: "Failed turns",
  typicalTurn: "Typical turn",
  perPerson: "Cost per person",
  perDay: "Cost per day",
  byModel: "By model",
  costMost: "People who cost most",
  model: "Model",
  cost: "Cost",
  turns: "Turns",
  failedShort: "Failed",
  stopped: "Stopped early",
  typical: "Typical",
  slow: "Slow",
  notRecorded: "Not recorded",
  noTurns: "No one used Aira in this period.",
  noFinished: "No finished turns",
  noOne: "No one used Aira",
  noAnswered: "No answered turns",
  tooEarly: "Too early in the month to estimate",
  team: "team",
  today: "so far today",
} as const

export function adminAiraSpan(from: string, to: string): string {
  return `${adminDate(from)} to ${adminDate(to)}, in UTC days`
}

export function adminCostOver(days: number): string {
  return `Cost, last ${days} days`
}

export function adminTeamCost(team: number, hideTeam: boolean): string {
  return hideTeam ? `plus ${adminMoney(team)} by the team` : `${adminMoney(team)} of it by the team`
}

export function adminMonthSoFar(month: string): string {
  return `${monthName.format(Date.parse(`${month}-01T00:00:00Z`))} so far`
}

export function adminMonthEnd(estimate: number | null): string {
  return estimate === null ? adminAiraCopy.tooEarly : `about ${adminMoney(estimate)} by month’s end`
}

export function adminFailedShare(failed: number, finished: number): string {
  return percent.format(failed / finished)
}

export function adminFailedNote(turns: { finished: number; failed: number; stopped: number; open: number }): string {
  const extra = [
    ...(turns.stopped > 0 ? [`${turns.stopped} stopped early`] : []),
    ...(turns.open > 0 ? [`${turns.open} still running`] : []),
  ]
  const all =
    turns.finished === 0 ? adminAiraCopy.noFinished : `${turns.failed} of ${adminPlural(turns.finished, "turn")}`
  return [all, ...extra].join(", ")
}

export function adminTook(milliseconds: number): string {
  const whole = milliseconds / 1_000
  if (whole < 10) return `${seconds.format(whole)}\u00a0s`
  return whole < 60 ? `${Math.round(whole)}\u00a0s` : `${seconds.format(whole / 60)}\u00a0min`
}

export function adminSlowNote(slow: number): string {
  return `1 in 20 takes over ${adminTook(slow)}`
}

export function adminPeopleNote(used: number, reached: number, allowance: number): string {
  const people = `${adminPlural(used, "person", "people")} used Aira`
  return `${people}, ${reached === 0 ? "none" : reached} used up a week’s ${adminMoney(allowance)}`
}

export function adminModelName(model: string | null): string {
  if (model === null) return adminAiraCopy.notRecorded
  const [, family, major, minor] = /^claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?$/.exec(model) ?? []
  if (family === undefined || major === undefined) return model
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}${minor === undefined ? "" : `.${minor}`}`
}

export function adminAxisMoney(nanodollars: number): string {
  const dollars = nanodollars / 1_000_000_000
  return Number.isInteger(dollars) ? wholeAxisDollars.format(dollars) : axisDollars.format(dollars)
}

export function adminDayCost(
  day: string,
  costs: readonly { readonly model: string | null; readonly cost: number }[],
): string {
  if (costs.length === 0) return `${adminDate(day)}: ${adminMoney(0)}`
  const total = costs.reduce((sum, each) => sum + each.cost, 0)
  const parts = costs.map((each) => `${adminModelName(each.model)} ${adminMoney(each.cost)}`)
  return `${adminDate(day)}: ${adminMoney(total)}, ${parts.join(", ")}`
}
