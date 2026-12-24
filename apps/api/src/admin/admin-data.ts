import type { AdminActivity, AdminOverview, AdminPeople, AdminPerson, AdminPersonView } from "@airdesign/catalog"
import { buildStamp } from "@airdesign/catalog"
import { allowance } from "@airdesign/usage"

import { smokeEmail } from "../account/account.js"
import { accountRows, feedbackRows, type AccountRow, type FeedbackRow } from "../account/account-counts.js"
import { airaActiveDays, airaDays, airaFailures, airaTotals, type AiraRow } from "../aira/aira-counts.js"
import { deckDays, deckTotals, editDays, ownerDays, type DeckTotals, type OwnerDay } from "../doom/deck-counts.js"
import { connectedDays, liveAgents, type AgentRow } from "../oauth/grant-counts.js"
import { adminCredits } from "../usage/credit-grants.js"
import { spentSince, weekSpends } from "../usage/usage-counts.js"
import type { Sql } from "../platform/pool.js"
import type { AdminSettings } from "../platform/start-settings.js"
import type { AdminFetch, SourceDesk } from "./admin-ask.js"
import { clipped, needsYou, needWindows } from "./admin-needs.js"
import { stageOf } from "./admin-stage.js"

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
  readonly commit: string | undefined
  readonly started: number
}

export type AdminDeps = {
  readonly session: Sql
  readonly deck: Sql
  readonly desk: AdminDesk | undefined
}

type AdminAsk = { readonly hideTeam: boolean }

const day = 86_400_000
const week = 7 * day
const shownWeeks = 6
const activityDays = 30

function knownCommit(commit: string | undefined): string | undefined {
  const built = buildStamp(commit).commit
  return built === "unknown" ? undefined : built
}

export function openAdminDesk(
  options: AdminOptions | undefined,
  now: () => number,
  commit?: string,
): AdminDesk | undefined {
  if (options === undefined || options.settings.emails.length === 0) return undefined
  const cap = options.allowance
  return {
    settings: options.settings,
    fetch: options.fetch ?? fetch,
    now,
    wait: options.wait ?? 3_000,
    kept: new Map(),
    worked: new Map(),
    admins: new Set(options.settings.emails.map((email) => email.toLowerCase())),
    team: new Set([...options.team, smokeEmail].map((email) => email.trim().toLowerCase())),
    userSecret: options.userSecret,
    allowance: cap !== undefined && Number.isFinite(cap) && cap >= 0 ? Math.floor(cap) : allowance,
    commit: knownCommit(commit),
    started: now(),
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

export function feedbackShown(desk: SourceDesk, sent: readonly FeedbackRow[], most: number): AdminOverview["feedback"] {
  return sent.slice(0, 20).map((row) => ({
    at: row.at.toISOString(),
    email: row.email,
    words: clipped(row.text, most),
    from: row.sender,
    issue: desk.settings.linear === undefined ? null : row.linear_issue,
  }))
}

export function shownTo(desk: AdminDesk, ask: AdminAsk) {
  return (email: string) => !ask.hideTeam || !desk.team.has(email.toLowerCase())
}

async function decksBy(db: Sql, monday: number, owner?: string): Promise<Map<string, DeckTotals>> {
  return new Map((await deckTotals(db, new Date(monday), owner)).map((row) => [row.owner, row]))
}

async function airaBy(db: Sql, month: number, email?: string): Promise<Map<string, AiraRow>> {
  return new Map((await airaTotals(db, new Date(month), email)).map((row) => [row.email, row]))
}

function lastSeen(account: AccountRow, decks: DeckTotals | undefined, aira: AiraRow | undefined): Date | null {
  return latest(decks?.edited, aira?.last, account.created)
}

function madeDeck(decks: DeckTotals | undefined, aira: AiraRow | undefined): boolean {
  return (decks?.made ?? 0) > 0 || (aira?.turns ?? 0) > 0
}

function daysBy(
  edited: readonly OwnerDay[],
  turns: readonly { readonly email: string; readonly day: string }[],
): Map<string, Set<string>> {
  const by = new Map<string, Set<string>>()
  const add = (who: string, on: string) => by.set(who, (by.get(who) ?? new Set()).add(on))
  for (const row of edited) add(row.owner, row.day)
  for (const row of turns) add(row.email, row.day)
  return by
}

function activitySince(now: number): Date {
  return new Date(Math.floor(now / day) * day - (activityDays - 1) * day)
}

function personRow(
  desk: AdminDesk,
  account: AccountRow,
  decks: DeckTotals | undefined,
  aira: AiraRow | undefined,
  agents: readonly string[],
  days: ReadonlySet<string> | undefined,
): AdminPerson {
  const last = lastSeen(account, decks, aira)
  return {
    email: account.email,
    name: account.name.slice(0, 200),
    stage: stageOf({
      now: desk.now(),
      signedUp: account.created,
      lastActive: last,
      madeDeck: madeDeck(decks, aira),
    }),
    signedUp: when(account.created),
    lastActive: when(last),
    activeDays: days?.size ?? 0,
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
  const team = (email: string) => desk.team.has(email.toLowerCase())
  const kept = shownTo(desk, ask)
  const history = new Date(now - needWindows.history)
  const [all, decks, aira, agents, said, edited, turnDays, failures, spends] = await Promise.all([
    accountRows(deps.session),
    decksBy(deps.deck, monday),
    airaBy(deps.session, month),
    liveAgents(deps.session),
    feedbackRows(deps.session),
    ownerDays(deps.deck, history),
    airaActiveDays(deps.session, history),
    airaFailures(deps.session, new Date(now - needWindows.recent)),
    weekSpends(deps.session, new Date(monday)),
  ])
  const people = all.filter((account) => kept(account.email))
  const feedback = said.filter((row) => kept(row.email))
  const counted = new Set(people.map((account) => account.email))
  const ownDecks = [...decks.values()].filter((row) => kept(row.owner))
  const grants = agents.filter((row) => kept(row.principal))
  const connected = new Set(grants.map((row) => row.principal))
  const turns = [...aira.values()]
  const weeks = Array.from({ length: shownWeeks }, () => new Set<string>())
  for (const row of edited) if (kept(row.owner)) weeks[Math.floor((Date.parse(row.day) - first) / week)]?.add(row.owner)
  return {
    at: new Date(now).toISOString(),
    people: people.length,
    newPeople: people.filter((account) => account.created !== null && account.created.getTime() >= monday).length,
    active: weeks.at(-1)?.size ?? 0,
    decks: ownDecks.reduce((sum, row) => sum + row.decks, 0),
    newDecks: ownDecks.reduce((sum, row) => sum + row.fresh, 0),
    connected: connected.size,
    agents: mostUsed(grants),
    airaCost: {
      month: new Date(month).toISOString().slice(0, 7),
      people: turns.filter((row) => !team(row.email)).reduce((sum, row) => sum + count(row.month), 0),
      all: turns.reduce((sum, row) => sum + count(row.month), 0),
    },
    weeks: weeks.map((owners, at) => ({
      monday: new Date(first + at * week).toISOString().slice(0, 10),
      people: owners.size,
      partial: at === shownWeeks - 1,
    })),
    funnel: {
      signedUp: people.length,
      madeDeck: ownDecks.filter((row) => row.made > 0 && counted.has(row.owner)).length,
      usedAira: turns.filter((row) => row.turns > 0 && counted.has(row.email)).length,
      connected: [...connected].filter((email) => counted.has(email)).length,
    },
    hidden: all.filter((account) => team(account.email)).length,
    needsYou: needsYou({
      now,
      allowance: desk.allowance,
      people: people.map((account) => ({
        email: account.email,
        name: account.name,
        signedUp: account.created,
        lastActive: lastSeen(account, decks.get(account.email), aira.get(account.email)),
        madeDeck: madeDeck(decks.get(account.email), aira.get(account.email)),
      })),
      feedback,
      failures,
      spends: spends.map((row) => ({ ...row, spent: count(row.spent) })),
      activeDays: daysBy(edited, turnDays),
    }),
    feedback: feedbackShown(desk, feedback, 300),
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
  const since = activitySince(now)
  const [all, decks, aira, agents, edited, turns] = await Promise.all([
    accountRows(deps.session),
    decksBy(deps.deck, weekStart(now)),
    airaBy(deps.session, monthStart(now)),
    liveAgents(deps.session),
    ownerDays(deps.deck, since),
    airaActiveDays(deps.session, since),
  ])
  const active = daysBy(edited, turns)
  const named = agentsBy(agents)
  const rows = all.map((account) =>
    personRow(
      desk,
      account,
      decks.get(account.email),
      aira.get(account.email),
      named.get(account.email) ?? [],
      active.get(account.email),
    ),
  )
  return {
    people: rows
      .filter((row) => !ask.hideTeam || !row.team)
      .sort((a, b) => (b.lastActive ?? "").localeCompare(a.lastActive ?? "") || a.email.localeCompare(b.email))
      .slice(0, 5_000),
    hidden: rows.filter((row) => row.team).length,
  }
}

async function activity(deps: AdminDeps, email: string, from: Date): Promise<AdminActivity[]> {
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
  const since = activitySince(now)
  const [decks, aira, agents, feedback, credits, ledger, days, edited, turns] = await Promise.all([
    decksBy(deps.deck, monday, email),
    airaBy(deps.session, monthStart(now), email),
    liveAgents(deps.session, email),
    feedbackRows(deps.session, email),
    adminCredits(deps.session, email),
    spentSince(deps.session, email, new Date(monday)),
    activity(deps, email, since),
    ownerDays(deps.deck, since, email),
    airaActiveDays(deps.session, since, email),
  ])
  return {
    person: personRow(
      desk,
      account,
      decks.get(email),
      aira.get(email),
      agents.map((row) => row.name.slice(0, 120)),
      daysBy(edited, turns).get(email),
    ),
    credits: credits.credits,
    creditHistory: credits.creditHistory,
    week: {
      spent: count(ledger),
      allowed: desk.allowance,
    },
    agents: agents.slice(0, 20).map((row) => ({ name: row.name.slice(0, 120), connected: when(row.connected) })),
    activity: days,
    feedback: feedbackShown(desk, feedback, 4_000),
  }
}
