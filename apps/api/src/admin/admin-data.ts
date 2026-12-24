import type {
  AdminChanges,
  AdminFeedback,
  AdminAira,
  AdminOverview,
  AdminPeople,
  AdminPeriod,
  AdminPerson,
  AdminPersonView,
  AdminTimelineEntry,
  AdminWaitlist,
} from "@airdesign/catalog"
import { buildStamp } from "@airdesign/catalog"
import { allowance } from "@airdesign/usage"

import { smokeEmail } from "../account/account.js"
import { accountRows, type AccountRow } from "../account/account-counts.js"
import { feedbackRows, feedbackTotals, type FeedbackRow } from "../account/feedback-desk.js"
import {
  airaActiveDays,
  airaFailures,
  airaRecorded,
  airaSpends,
  airaTotals,
  type AiraRow,
} from "../aira/aira-counts.js"
import { deckRecords, deckStarts, deckTotals, ownerDays, type DeckTotals, type OwnerDay } from "../doom/deck-counts.js"
import { firstConnections, liveAgents, type AgentRow } from "../oauth/grant-counts.js"
import { adminCredits } from "../usage/credit-grants.js"
import { spentSince, weekSpends } from "../usage/usage-counts.js"
import type { Sql } from "../platform/pool.js"
import type { AdminSettings } from "../platform/start-settings.js"
import type { AdminFetch, SourceDesk } from "./admin-ask.js"
import { adminAira } from "./admin-aira.js"
import { barsOf, dayOf, figureOf, periodOf, weekStart } from "./admin-figures.js"
import { changesPage } from "./admin-changes.js"
import { feedbackPage, feedbackShown } from "./admin-feedback.js"
import { needsYou, needWindows } from "./admin-needs.js"
import { returningOf, returningSince } from "./admin-returning.js"
import { stageOf } from "./admin-stage.js"
import { waitingBy, waitlistOf } from "./admin-waitlist.js"
import { creditEntries, storedEntries, timelineOf, timelineSince } from "./admin-timeline.js"

export type AdminOptions = {
  readonly settings: AdminSettings
  readonly team: readonly string[]
  readonly userSecret?: string | undefined
  readonly allowance?: number | undefined
  readonly fetch?: AdminFetch
  readonly wait?: number
  readonly countWait?: number
}

export type AdminDesk = SourceDesk & {
  readonly admins: ReadonlySet<string>
  readonly team: ReadonlySet<string>
  readonly userSecret: string | undefined
  readonly allowance: number
  readonly commit: string | undefined
  readonly started: number
  readonly countWait: number
}

export type AdminDeps = {
  readonly session: Sql
  readonly deck: Sql
  readonly desk: AdminDesk | undefined
}

type AdminAsk = { readonly hideTeam: boolean }

const day = 86_400_000
const activityDays = 30
const shownInBar = 50

function knownCommit(commit: string | undefined): string | undefined {
  const built = buildStamp(commit).commit
  return built === "unknown" ? undefined : built
}

export function openAdminDesk(
  options: AdminOptions | undefined,
  now: () => number,
  origins: readonly string[],
  commit?: string,
): AdminDesk | undefined {
  if (options === undefined || options.settings.emails.length === 0) return undefined
  const cap = options.allowance
  return {
    settings: options.settings,
    fetch: options.fetch ?? fetch,
    now,
    origins,
    wait: options.wait ?? 3_000,
    kept: new Map(),
    worked: new Map(),
    admins: new Set(options.settings.emails.map((email) => email.toLowerCase())),
    team: new Set([...options.team, smokeEmail].map((email) => email.trim().toLowerCase())),
    userSecret: options.userSecret,
    allowance: cap !== undefined && Number.isFinite(cap) && cap >= 0 ? Math.floor(cap) : allowance,
    commit: knownCommit(commit),
    started: now(),
    countWait: options.countWait ?? 5_000,
  }
}

export function isAdmin(desk: AdminDesk | undefined, email: string | undefined): desk is AdminDesk {
  return desk !== undefined && email !== undefined && desk.admins.has(email.toLowerCase())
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

export function hiddenTeam(desk: AdminDesk, ask: AdminAsk): readonly string[] {
  return ask.hideTeam ? [...desk.team] : []
}

function shownTo(desk: AdminDesk, ask: AdminAsk) {
  return (email: string) => !ask.hideTeam || !desk.team.has(email.toLowerCase())
}

async function decksBy(db: Sql, owner?: string): Promise<Map<string, DeckTotals>> {
  return new Map((await deckTotals(db, owner)).map((row) => [row.owner, row]))
}

async function airaBy(db: Sql, email?: string): Promise<Map<string, AiraRow>> {
  return new Map((await airaTotals(db, email)).map((row) => [row.email, row]))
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
  ask: AdminAsk & { readonly days: AdminPeriod },
): Promise<AdminOverview | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const now = desk.now()
  const period = periodOf(now, ask.days)
  const start = new Date(period.before.from)
  const team = (email: string) => desk.team.has(email.toLowerCase())
  const kept = shownTo(desk, ask)
  const without = hiddenTeam(desk, ask)
  const history = new Date(now - needWindows.history)
  const [
    all,
    decks,
    aira,
    agents,
    connections,
    said,
    totals,
    edits,
    turnDays,
    failures,
    spends,
    starts,
    records,
    costs,
    aired,
  ] = await Promise.all([
    accountRows(deps.session),
    decksBy(deps.deck),
    airaBy(deps.session),
    liveAgents(deps.session),
    firstConnections(deps.session),
    feedbackRows(deps.session, { without, handled: false, most: 200 }),
    feedbackTotals(deps.session, { without }),
    ownerDays(deps.deck, new Date(Math.min(history.getTime(), period.before.from, returningSince(now)))),
    airaActiveDays(deps.session, history),
    airaFailures(deps.session, new Date(now - needWindows.recent)),
    weekSpends(deps.session, new Date(weekStart(now))),
    deckStarts(deps.deck, start),
    deckRecords(deps.deck, start),
    airaSpends(deps.session, {
      from: new Date(period.from),
      before: { from: start, to: new Date(period.before.to) },
    }),
    airaRecorded(deps.session, start),
  ])
  const people = all.filter((account) => kept(account.email))
  const grants = agents.filter((row) => kept(row.principal))
  const known = (at: Date | null) => at !== null && at.getTime() <= period.before.from
  const once = (who: string, at: Date) => ({ who, at: at.getTime(), amount: 1 })
  const edited = edits.filter((row) => kept(row.owner)).map((row) => once(row.owner, row.first))
  const spent = costs
    .map((row) => ({ who: row.email, at: row.day.getTime(), amount: count(row.cost) }))
    .filter((row) => row.amount > 0)
  const joined = people.flatMap((account) => (account.created === null ? [] : [once(account.email, account.created)]))
  const connected = connections.filter((row) => kept(row.principal))
  const joiners = joined.filter((row) => row.at >= period.from).map((row) => row.who)
  const everConnected = new Set(connections.map((row) => row.principal))
  const names = new Map(all.map((account) => [account.email, account.name.slice(0, 200)]))
  const datesBegan = all.some((account) => account.created !== null && account.created.getTime() < period.from)
  return {
    at: new Date(now).toISOString(),
    people: people.length,
    decks: [...decks.values()].reduce((sum, row) => sum + (kept(row.owner) ? row.decks : 0), 0),
    connected: new Set(grants.map((row) => row.principal)).size,
    agents: mostUsed(grants),
    period: {
      days: period.days,
      from: new Date(period.from).toISOString(),
      before: { from: start.toISOString(), to: new Date(period.before.to).toISOString() },
    },
    figures: {
      signedUp: figureOf(
        period,
        joined,
        "amounts",
        all.some((account) => known(account.created)),
      ),
      active: figureOf(period, edited, "people", records.edits),
      madeDecks: figureOf(
        period,
        starts.filter((row) => kept(row.owner)).map((row) => once(row.owner, row.created)),
        "amounts",
        records.decks,
      ),
      connected: figureOf(
        period,
        connected.map((row) => once(row.principal, row.connected)),
        "amounts",
        connections.some((row) => known(row.connected)),
      ),
      airaCost: figureOf(
        period,
        spent.filter((row) => kept(row.who)),
        "amounts",
        aired,
      ),
    },
    airaCostWithTeam: figureOf(period, spent, "amounts", aired).value,
    bars: barsOf(period, edited).map((bar) => ({
      from: dayOf(bar.from),
      to: dayOf(bar.to),
      partial: bar.to + day > now,
      people: bar.who.size,
      who: [...bar.who]
        .sort()
        .slice(0, shownInBar)
        .map((email) => ({ email, name: names.get(email) ?? "" })),
    })),
    funnel: {
      signedUp: joiners.length,
      madeDeck: joiners.filter((email) => (decks.get(email)?.made ?? 0) > 0).length,
      usedAira: joiners.filter((email) => (aira.get(email)?.turns ?? 0) > 0).length,
      connected: joiners.filter((email) => everConnected.has(email)).length,
      undated: datesBegan ? 0 : people.filter((account) => account.created === null).length,
    },
    hideTeam: ask.hideTeam,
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
      feedback: said,
      failures,
      spends: spends.map((row) => ({ ...row, spent: count(row.spent) })),
      activeDays: daysBy(
        edits.filter((row) => row.last >= history),
        turnDays,
      ),
    }),
    openFeedback: totals.open,
    feedback: feedbackShown(desk, said.slice(0, 20), 300),
    returning: returningOf({
      now,
      people: people.map((account) => ({ email: account.email, name: account.name, signedUp: account.created })),
      edits: edited,
      connected: everConnected,
    }),
  }
}

export async function adminPeople(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAsk,
): Promise<AdminPeople | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const since = activitySince(desk.now())
  const [all, decks, aira, agents, edited, turns] = await Promise.all([
    accountRows(deps.session),
    decksBy(deps.deck),
    airaBy(deps.session),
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

export async function adminWaitlist(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAsk,
): Promise<AdminWaitlist | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const [waiting, accounts] = await Promise.all([waitingBy(deps.session), accountRows(deps.session)])
  return waitlistOf(waiting, accounts, desk.team, ask.hideTeam)
}

function feedbackEntries(desk: AdminDesk, sent: readonly FeedbackRow[]): AdminTimelineEntry[] {
  return sent.map((row) => ({
    kind: "feedback",
    at: row.at.toISOString(),
    text: row.text,
    sender: row.sender,
    link: null,
    ...(row.handled === null ? {} : { handled: { at: row.handled.at.toISOString(), by: row.handled.by } }),
    ...(row.linear_issue === null || desk.settings.linear === undefined ? {} : { issue: row.linear_issue }),
  }))
}

export async function personSince(deps: AdminDeps, desk: AdminDesk, email: string): Promise<Date | undefined> {
  const [[account], decks, aira] = await Promise.all([
    accountRows(deps.session, email),
    decksBy(deps.deck, email),
    airaBy(deps.session, email),
  ])
  return account && timelineSince(desk.now(), lastSeen(account, decks.get(account.email), aira.get(account.email)))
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
  const recent = activitySince(now)
  const [decks, aira, agents, credits, waiting, ledger, feedback, edited, turns] = await Promise.all([
    decksBy(deps.deck, email),
    airaBy(deps.session, email),
    liveAgents(deps.session, email),
    adminCredits(deps.session, email),
    waitingBy(deps.session, email),
    spentSince(deps.session, email, new Date(monday)),
    feedbackRows(deps.session, { email, most: 200 }),
    ownerDays(deps.deck, recent, email),
    airaActiveDays(deps.session, recent, email),
  ])
  const since = timelineSince(now, lastSeen(account, decks.get(email), aira.get(email)))
  const stored = await storedEntries(deps, email, since)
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
    waiting: waiting.get(email) ?? [],
    week: {
      spent: count(ledger),
      allowed: desk.allowance,
    },
    agents: agents.slice(0, 20).map((row) => ({ name: row.name.slice(0, 120), connected: when(row.connected) })),
    timeline: timelineOf(since, now, when(account.created), [
      ...stored,
      ...creditEntries(credits.creditHistory),
      ...feedbackEntries(desk, feedback),
    ]),
  }
}

export async function adminFeedback(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAsk,
): Promise<AdminFeedback | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  const [all, page] = await Promise.all([
    accountRows(deps.session),
    feedbackPage(deps.session, desk, hiddenTeam(desk, ask)),
  ])
  return { hidden: all.filter((account) => desk.team.has(account.email.toLowerCase())).length, ...page }
}

export async function adminAiraView(
  deps: AdminDeps,
  viewer: string | undefined,
  ask: AdminAsk & { readonly days: AdminPeriod },
): Promise<AdminAira | "not-found"> {
  return isAdmin(deps.desk, viewer) ? adminAira(deps.session, deps.desk, ask) : "not-found"
}

export async function adminChanges(deps: AdminDeps, viewer: string | undefined): Promise<AdminChanges | "not-found"> {
  return isAdmin(deps.desk, viewer) ? changesPage(deps.session) : "not-found"
}
