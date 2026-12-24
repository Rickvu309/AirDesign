import type { AdminAira, AdminPeriod } from "@airdesign/catalog"

import { accountRows } from "../account/account-counts.js"
import { reachedAllowance, turnGroups, turnSpeeds, type TurnGroup, type TurnSpeed } from "../aira/aira-turn-counts.js"
import type { Sql } from "../platform/pool.js"
import type { AdminDesk } from "./admin-data.js"

const day = 86_400_000
const paceNeeds = 3 * day
const mostCostly = 10

type Tally = { cost: number; finished: number; failed: number; stopped: number; open: number }

function tally(groups: readonly TurnGroup[]): Tally {
  const sum: Tally = { cost: 0, finished: 0, failed: 0, stopped: 0, open: 0 }
  for (const group of groups) {
    sum.cost += Number(group.cost)
    sum.finished += group.finished
    sum.failed += group.failed
    sum.stopped += group.stopped
    sum.open += group.open
  }
  return sum
}

function grouped<Key>(groups: readonly TurnGroup[], keyOf: (group: TurnGroup) => Key): [Key, TurnGroup[]][] {
  const by = new Map<Key, TurnGroup[]>()
  for (const group of groups) {
    const key = keyOf(group)
    const held = by.get(key)
    if (held === undefined) by.set(key, [group])
    else held.push(group)
  }
  return [...by]
}

function speedOf(row: TurnSpeed | undefined): AdminAira["speed"] {
  return row === undefined ? null : { typical: Math.round(row.typical), slow: Math.round(row.slow) }
}

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10)
const costOf = (groups: readonly TurnGroup[]) => tally(groups).cost

export async function adminAira(
  session: Sql,
  desk: AdminDesk,
  ask: { readonly hideTeam: boolean; readonly days: AdminPeriod },
): Promise<AdminAira> {
  const now = desk.now()
  const today = new Date(now)
  const month = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)
  const nextMonth = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)
  const from = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (ask.days - 1))
  const without = ask.hideTeam ? [...desk.team] : []
  const [accounts, all, speeds, reached] = await Promise.all([
    accountRows(session),
    turnGroups(session, new Date(Math.min(from, month))),
    turnSpeeds(session, new Date(from), without),
    reachedAllowance(session, new Date(from), desk.allowance, without),
  ])
  const team = (email: string) => desk.team.has(email.toLowerCase())
  const names = new Map(accounts.map((account) => [account.email, account.name]))
  const inPeriod = all.filter((group) => group.day >= dayOf(from))
  const inMonth = all.filter((group) => group.day >= dayOf(month))
  const kept = (groups: readonly TurnGroup[]) => groups.filter((group) => !ask.hideTeam || !team(group.email))
  const teams = (groups: readonly TurnGroup[]) => groups.filter((group) => team(group.email))
  const shown = kept(inPeriod)
  const monthCost = costOf(kept(inMonth))
  const { cost, ...turns } = tally(shown)
  const byDay = new Map(grouped(shown, (group) => group.day))
  const people = grouped(shown, (group) => group.email).map(([email, groups]) => ({ email, ...tally(groups) }))
  return {
    at: today.toISOString(),
    days: ask.days,
    from: dayOf(from),
    to: dayOf(now),
    cost: { shown: cost, team: costOf(teams(inPeriod)) },
    turns,
    speed: speedOf(speeds.find((row) => row.every)),
    people: {
      used: people.filter((person) => person.finished > 0).length,
      reachedAllowance: reached,
      allowance: desk.allowance,
    },
    month: {
      month: dayOf(month).slice(0, 7),
      shown: monthCost,
      team: costOf(teams(inMonth)),
      estimate: now - month < paceNeeds ? null : Math.round((monthCost / (now - month)) * (nextMonth - month)),
    },
    models: grouped(shown, (group) => group.model)
      .map(([model, groups]) => ({
        model,
        ...tally(groups),
        speed: speedOf(speeds.find((row) => !row.every && row.model === model)),
      }))
      .sort((a, b) => b.cost - a.cost || (a.model ?? "").localeCompare(b.model ?? "")),
    daily: Array.from({ length: ask.days }, (_, at) => {
      const key = dayOf(from + at * day)
      return {
        day: key,
        costs: grouped(byDay.get(key) ?? [], (group) => group.model)
          .map(([model, groups]) => ({ model, cost: costOf(groups) }))
          .filter((row) => row.cost > 0),
      }
    }),
    costliest: people
      .filter((person) => person.cost > 0)
      .sort((a, b) => b.cost - a.cost || a.email.localeCompare(b.email))
      .slice(0, mostCostly)
      .map((person) => ({
        ...person,
        name: (names.get(person.email) ?? "").slice(0, 200),
        team: team(person.email),
      })),
    hidden: accounts.filter((account) => team(account.email)).length,
  }
}
