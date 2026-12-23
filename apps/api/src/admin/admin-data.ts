import type {
  AdminActivity,
  AdminAgentAnswer,
  AdminAgentAsk,
  AdminOverview,
  AdminPeople,
  AdminPerson,
  AdminPersonView,
} from "@airdesign/catalog"
import { allowance } from "@airdesign/usage"

import { smokeEmail } from "../account/account.js"
import { accountRows, feedbackRows, type AccountRow } from "../account/account-counts.js"
import { airaDays, airaTotals, type AiraRow } from "../aira/aira-counts.js"
import { deckDays, deckTotals, editDays, ownerWeeks, type DeckTotals } from "../doom/deck-counts.js"
import { connectedDays, liveAgents, type AgentRow } from "../oauth/grant-counts.js"
import { adminCredits } from "../usage/credit-grants.js"
import { spentSince } from "../usage/usage-counts.js"
import type { Sql } from "../platform/pool.js"
import type { AdminSettings } from "../platform/start-settings.js"
import { accountId } from "../signals/signals.js"
import {
  githubOverview,
  intercomOverview,
  intercomPerson,
  posthogOverview,
  posthogPerson,
  sentryOverview,
  sentryPerson,
  type AdminFetch,
  linearLinks,
  type SourceDesk,
} from "./admin-sources.js"

export type AdminOptions = {
  readonly settings: AdminSettings
  readonly team: readonly string[]
  readonly userSecret?: string | undefined
  readonly allowance?: number | undefined
  readonly fetch?: AdminFetch
  readonly wait?: number
}

export type AdminDesk = SourceDesk & {
  readonly admins: ReadonlySet<string>
  readonly team: ReadonlySet<string>
  readonly userSecret: string | undefined
  readonly allowance: number
}

type AdminDeps = {
  readonly session: Sql
  readonly deck: Sql
  readonly desk: AdminDesk | undefined
}

type AdminAsk = { readonly hideTeam: boolean }

const day = 86_400_000
const week = 7 * day
const shownWeeks = 6
const activityDays = 30

export function openAdminDesk(options: AdminOptions | undefined, now: () => number): AdminDesk | undefined {
  if (options === undefined || options.settings.emails.length === 0) return undefined
  const cap = options.allowance
  return {
    settings: options.settings,
    fetch: options.fetch ?? fetch,
    now,
    wait: options.wait ?? 3_000,
    kept: new Map(),
    admins: new Set(options.settings.emails.map((email) => email.toLowerCase())),
    team: new Set([...options.team, smokeEmail].map((email) => email.trim().toLowerCase())),
    userSecret: options.userSecret,
    allowance: cap !== undefined && Number.isFinite(cap) && cap >= 0 ? Math.floor(cap) : allowance,
  }
}

export function isAdmin(desk: AdminDesk | undefined, email: string | undefined): desk is AdminDesk {
  return desk !== undefined && email !== undefined && desk.admins.has(email.toLowerCase())
}

function weekStart(now: number): number {
  const at = new Date(now)
  return Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() - ((at.getUTCDay() + 6) % 7))
}

function monthStart(now: number): number {
  const at = new Date(now)
  return Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1)
}

function count(value: unknown): number {
  const number = Number(value ?? 0)
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0
}

function when(value: Date | null | undefined): string | null {
  return value === null || value === undefined || !Number.isFinite(value.getTime()) ? null : value.toISOString()
}

function latest(...times: readonly (Date | null | undefined)[]): Date | null {
  const known = times.filter((each): each is Date => each instanceof Date && Number.isFinite(each.getTime()))
  return known.length === 0 ? null : new Date(Math.max(...known.map((each) => each.getTime())))
}

function agentsBy(rows: readonly AgentRow[]): Map<string, string[]> {
  const by = new Map<string, string[]>()
  for (const row of rows) by.set(row.principal, [...(by.get(row.principal) ?? []), row.name.slice(0, 120)])
  return by
}

function mostUsed(rows: readonly AgentRow[]): string[] {
  const uses = new Map<string, number>()
  for (const row of rows) uses.set(row.name, (uses.get(row.name) ?? 0) + 1)
  return [...uses]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([name]) => name.slice(0, 120))
}

async function feedbackLinks(
  db: Sql,
  desk: SourceDesk,
  email?: string,
): Promise<{ at: string; email: string; link: string | null }[]> {
  const rows = (await feedbackRows(db, email)).slice(0, 20)
  const links = await linearLinks(
    desk,
    rows.flatMap((row) => (row.linear_issue === null ? [] : [row.linear_issue])),
  )
  return rows.map((row) => ({
    at: row.at.toISOString(),
    email: row.email,
    link: row.linear_issue === null ? null : (links.get(row.linear_issue) ?? null),
  }))
}

async function decksBy(db: Sql, monday: number, owner?: string): Promise<Map<string, DeckTotals>> {
  return new Map((await deckTotals(db, new Date(monday), owner)).map((row) => [row.owner, row]))
}

async function airaBy(db: Sql, month: number, email?: string): Promise<Map<string, AiraRow>> {
  return new Map((await airaTotals(db, new Date(month), email)).map((row) => [row.email, row]))
}

function personRow(
  desk: AdminDesk,
  account: AccountRow,
  decks: DeckTotals | undefined,
  aira: AiraRow | undefined,
  agents: readonly string[],
): AdminPerson {
  return {
    email: account.email,
    name: account.name.slice(0, 200),
    signedUp: when(account.created),
    lastActive: when(latest(decks?.edited, aira?.last, account.created)),
    decks: decks?.decks ?? 0,
    slides: decks?.slides ?? 0,
    airaTurns: aira?.turns ?? 0,
    airaCost: count(aira?.total),
    agents: agents.slice(0, 20),
    team: desk.team.has(account.email.toLowerCase()),
  }
}

export async function adminOverview(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAsk,
): Promise<AdminOverview | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const now = desk.now()
  const monday = weekStart(now)
  const month = monthStart(now)
  const first = monday - (shownWeeks - 1) * week
  const [all, decks, aira, agents, feedback, weeks, sentry, posthog, github, intercom] = await Promise.all([
    accountRows(deps.session),
    decksBy(deps.deck, monday),
    airaBy(deps.session, month),
    liveAgents(deps.session),
    feedbackLinks(deps.session, desk),
    ownerWeeks(deps.deck, new Date(first)),
    sentryOverview(desk),
    posthogOverview(desk, ask.hideTeam),
    githubOverview(desk),
    intercomOverview(desk),
  ])
  const team = (email: string) => desk.team.has(email.toLowerCase())
  const kept = (email: string) => !ask.hideTeam || !team(email)
  const people = all.filter((account) => kept(account.email))
  const counted = new Set(people.map((account) => account.email))
  const ownDecks = [...decks.values()].filter((row) => kept(row.owner))
  const grants = agents.filter((row) => kept(row.principal))
  const connected = new Set(grants.map((row) => row.principal))
  const turns = [...aira.values()]
  const thisWeek = new Set(
    weeks.filter((row) => row.week === shownWeeks - 1 && kept(row.owner)).map((row) => row.owner),
  )
  return {
    at: new Date(now).toISOString(),
    people: people.length,
    newPeople: people.filter((account) => account.created !== null && account.created.getTime() >= monday).length,
    active: thisWeek.size,
    decks: ownDecks.reduce((sum, row) => sum + row.decks, 0),
    newDecks: ownDecks.reduce((sum, row) => sum + row.fresh, 0),
    connected: connected.size,
    agents: mostUsed(grants),
    airaCost: {
      month: new Date(month).toISOString().slice(0, 7),
      people: turns.filter((row) => !team(row.email)).reduce((sum, row) => sum + count(row.month), 0),
      all: turns.reduce((sum, row) => sum + count(row.month), 0),
    },
    weeks: Array.from({ length: shownWeeks }, (_, at) => ({
      monday: new Date(first + at * week).toISOString().slice(0, 10),
      people: new Set(weeks.filter((row) => row.week === at && kept(row.owner)).map((row) => row.owner)).size,
      partial: at === shownWeeks - 1,
    })),
    funnel: {
      signedUp: people.length,
      madeDeck: ownDecks.filter((row) => row.made > 0 && counted.has(row.owner)).length,
      usedAira: turns.filter((row) => row.turns > 0 && counted.has(row.email)).length,
      connected: [...connected].filter((email) => counted.has(email)).length,
    },
    hidden: all.filter((account) => team(account.email)).length,
    feedback: feedback.filter((row) => kept(row.email)).slice(0, 20),
    sentry,
    posthog,
    github,
    intercom,
  }
}

export async function adminPeople(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAsk,
): Promise<AdminPeople | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const now = desk.now()
  const [all, decks, aira, agents] = await Promise.all([
    accountRows(deps.session),
    decksBy(deps.deck, weekStart(now)),
    airaBy(deps.session, monthStart(now)),
    liveAgents(deps.session),
  ])
  const named = agentsBy(agents)
  const rows = all.map((account) =>
    personRow(desk, account, decks.get(account.email), aira.get(account.email), named.get(account.email) ?? []),
  )
  return {
    people: rows
      .filter((row) => !ask.hideTeam || !row.team)
      .sort((a, b) => (b.lastActive ?? "").localeCompare(a.lastActive ?? "") || a.email.localeCompare(b.email))
      .slice(0, 5_000),
    hidden: rows.filter((row) => row.team).length,
  }
}

async function activity(deps: AdminDeps, email: string, since: number): Promise<AdminActivity[]> {
  const from = new Date(since)
  const [aira, edits, connected, made] = await Promise.all([
    airaDays(deps.session, email, from),
    editDays(deps.deck, email, from),
    connectedDays(deps.session, email, from),
    deckDays(deps.deck, email, from),
  ])
  const rows: AdminActivity[] = [
    ...aira.map((row) => ({ day: row.day, kind: "aira" as const, count: row.count, cost: count(row.cost) })),
    ...edits.map((row) =>
      row.agent === null
        ? { day: row.day, kind: "edits" as const, count: row.count }
        : { day: row.day, kind: "agent" as const, count: row.count, agent: row.agent.slice(0, 120) },
    ),
    ...connected.map((row) => ({
      day: row.day,
      kind: "connected" as const,
      count: row.count,
      agent: row.name.slice(0, 120),
    })),
    ...made.map((row) => ({ day: row.day, kind: "decks" as const, count: row.count })),
  ]
  return rows.sort((a, b) => b.day.localeCompare(a.day) || a.kind.localeCompare(b.kind)).slice(0, 200)
}

export async function adminPerson(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAsk & { readonly email: string },
): Promise<AdminPersonView | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const email = ask.email.toLowerCase()
  const [account] = await accountRows(deps.session, email)
  if (account === undefined) return "not-found"
  const now = desk.now()
  const monday = weekStart(now)
  const since = Date.UTC(
    new Date(now).getUTCFullYear(),
    new Date(now).getUTCMonth(),
    new Date(now).getUTCDate() - (activityDays - 1),
  )
  const [decks, aira, agents, feedback, credits, ledger, days, sentry, posthog, intercom] = await Promise.all([
    decksBy(deps.deck, monday, email),
    airaBy(deps.session, monthStart(now), email),
    liveAgents(deps.session, email),
    feedbackLinks(deps.session, desk, email),
    adminCredits(deps.session, email),
    spentSince(deps.session, email, new Date(monday)),
    activity(deps, email, since),
    sentryPerson(desk, email),
    posthogPerson(desk, desk.userSecret === undefined ? undefined : accountId(desk.userSecret, email)),
    intercomPerson(desk, email),
  ])
  return {
    person: personRow(
      desk,
      account,
      decks.get(email),
      aira.get(email),
      agents.map((row) => row.name.slice(0, 120)),
    ),
    credits: credits.credits,
    creditHistory: credits.creditHistory,
    week: {
      spent: count(ledger),
      allowed: desk.allowance,
    },
    agents: agents.slice(0, 20).map((row) => ({ name: row.name.slice(0, 120), connected: when(row.connected) })),
    activity: days,
    feedback: feedback.slice(0, 20),
    sentry,
    posthog,
    intercom,
  }
}

function adminAnswer(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAgentAsk,
): Promise<AdminAgentAnswer | "not-found"> {
  if (ask.view === "person") return adminPerson(deps, viewer, ask)
  return ask.view === "people" ? adminPeople(deps, viewer, ask) : adminOverview(deps, viewer, ask)
}

export function adminReads(deps: Omit<AdminDeps, "desk">, desk: AdminDesk | undefined) {
  return (email: string) =>
    isAdmin(desk, email) ? (ask: AdminAgentAsk) => adminAnswer({ ...deps, desk }, email, ask) : undefined
}
