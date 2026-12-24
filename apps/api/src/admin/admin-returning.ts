import { adminReturnWeeks, type AdminReturning } from "@airdesign/catalog"
import { dayOf, weekStart } from "./admin-figures.js"

const week = 7 * 86_400_000
const named = 50

type Person = { readonly email: string; readonly name: string; readonly signedUp: Date | null }
type Edited = { readonly who: string; readonly at: number }

export const returningSince = (now: number) => weekStart(now) - (adminReturnWeeks - 1) * week

export function returningOf({
  now,
  people,
  edits,
  connected,
}: {
  readonly now: number
  readonly people: readonly Person[]
  readonly edits: readonly Edited[]
  readonly connected: ReadonlySet<string>
}): AdminReturning {
  const since = returningSince(now)
  const thisWeek = weekStart(now)
  const weeksBy = new Map<string, Set<number>>()
  for (const { who, at } of edits) weeksBy.set(who, (weeksBy.get(who) ?? new Set()).add(weekStart(at)))
  const dated = people.flatMap(({ email, name, signedUp }) =>
    signedUp === null ? [] : [{ email, name, from: Math.min(weekStart(signedUp.getTime()), thisWeek) }],
  )
  const recent = dated
    .filter((person) => person.from >= since)
    .map((person) => ({
      ...person,
      connected: connected.has(person.email),
      weeks: [...(weeksBy.get(person.email) ?? [])]
        .map((at) => (at - person.from) / week)
        .filter((at) => at >= 0)
        .sort((a, b) => a - b),
    }))
  const starts = [...new Set(recent.map((person) => person.from))].sort((a, b) => b - a)
  const ageOf = (from: number) => (thisWeek - from) / week
  const wholeWeeks = Math.max(0, ...starts.map(ageOf))
  const sharesOf = (group: typeof recent) =>
    Array.from({ length: wholeWeeks }, (_, at) => {
      const over = group.filter((person) => ageOf(person.from) > at)
      return { people: over.length, back: over.filter((person) => person.weeks.includes(at)).length }
    })
  return {
    weeks: starts.map((from) => {
      const joined = recent.filter((person) => person.from === from)
      return {
        from: dayOf(from),
        people: joined.length,
        back: Array.from(
          { length: ageOf(from) + 1 },
          (_, at) => joined.filter((person) => person.weeks.includes(at)).length,
        ),
        who: joined
          .sort((a, b) => b.weeks.length - a.weeks.length || a.email.localeCompare(b.email))
          .slice(0, named)
          .map(({ email, name, weeks }) => ({ email, name: name.slice(0, 200), weeks })),
      }
    }),
    agentSplit: {
      connected: sharesOf(recent.filter((person) => person.connected)),
      none: sharesOf(recent.filter((person) => !person.connected)),
    },
    earlier: dated.length - recent.length,
    undated: people.length - dated.length,
  }
}
