import {
  joinTimeline,
  type AdminAgentAnswer,
  type AdminAgentAsk,
  type AdminHealthAnswer,
  type AdminLinkedFeedback,
  type AdminOverviewAnswer,
  type AdminOverviewServices,
  type AdminPeriod,
  type AdminPersonAnswer,
  type AdminPersonServices,
  type AdminServiceAsk,
  type AdminSource,
  type AdminStorageAnswer,
  type AdminTimelineEntry,
} from "@airdesign/catalog"

import { feedbackRows } from "../account/feedback-desk.js"
import { accountId } from "../signals/signals.js"
import { agentsUse, wholeAgents } from "./admin-agents.js"
import {
  adminChanges,
  adminFeedback,
  adminAiraView,
  adminOverview,
  adminPeople,
  adminPerson,
  adminWaitlist,
  hiddenTeam,
  isAdmin,
  personSince,
  type AdminDeps,
  type AdminDesk,
} from "./admin-data.js"
import { feedbackShown } from "./admin-feedback.js"
import { adminHealth, healthAsks } from "./admin-health.js"
import {
  githubOverview,
  intercomOverview,
  intercomPerson,
  linearLinks,
  posthogOverview,
  posthogPerson,
  posthogStorage,
  sentryOverview,
  sentryPerson,
  siteVisits,
} from "./admin-sources.js"
import { adminStorage } from "./admin-storage.js"

type Asks<Services> = { readonly [Name in keyof Omit<Services, "linear">]: () => Promise<Services[Name]> }
type OverviewAsk = { readonly hideTeam: boolean; readonly days: AdminPeriod }
type Feedback = readonly { readonly issue: string | null }[]

function overviewAsks(desk: AdminDesk, { hideTeam, days }: OverviewAsk): Asks<AdminOverviewServices> {
  return {
    sentry: () => sentryOverview(desk),
    posthog: () => posthogOverview(desk, hideTeam, days),
    visits: () => siteVisits(desk, days),
    github: () => githubOverview(desk),
    intercom: () => intercomOverview(desk),
  }
}

function personAsks(desk: AdminDesk, email: string, since: Date): Asks<AdminPersonServices> {
  return {
    sentry: () => sentryPerson(desk, email, since),
    posthog: () =>
      posthogPerson(desk, desk.userSecret === undefined ? undefined : accountId(desk.userSecret, email), since),
    intercom: () => intercomPerson(desk, email),
  }
}

const linksAtOnce = 50

async function linksOf(desk: AdminDesk, feedback: Feedback): Promise<ReadonlyMap<string, string>> {
  const issues = feedback.flatMap((row) => (row.issue === null ? [] : [row.issue]))
  const batches = Array.from({ length: Math.ceil(issues.length / linksAtOnce) }, (_, at) =>
    linearLinks(desk, issues.slice(at * linksAtOnce, (at + 1) * linksAtOnce)),
  )
  return new Map((await Promise.all(batches)).flatMap((batch) => [...batch]))
}

async function linkList(desk: AdminDesk, feedback: Feedback) {
  return { links: [...(await linksOf(desk, feedback))].map(([issue, link]) => ({ issue, link })) }
}

async function linked<Row extends { issue: string | null }>(desk: AdminDesk, feedback: readonly Row[]) {
  const links = await linksOf(desk, feedback)
  return feedback.map(({ issue, ...row }) => ({ ...row, link: issue === null ? null : (links.get(issue) ?? null) }))
}

export async function adminService(deps: AdminDeps, viewer: string | undefined, ask: AdminServiceAsk) {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  if (ask.view === "health") return healthAsks(desk)[ask.service]()
  const since = ask.email === undefined ? undefined : await personSince(deps, desk, ask.email)
  if (ask.email !== undefined && since === undefined) return "not-found"
  if (ask.service === "storage") return posthogStorage(desk)
  if (ask.service === "feedback-links") {
    const page = await adminFeedback(deps, viewer, ask)
    return page === "not-found" ? page : linkList(desk, [...page.open.items, ...page.handled.items])
  }
  if (ask.service === "linear") {
    const whose =
      ask.email === undefined
        ? { without: hiddenTeam(desk, ask), handled: false, most: 20 }
        : { email: ask.email, most: 200 }
    return linkList(desk, feedbackShown(desk, await feedbackRows(deps.session, whose), 1))
  }
  if (ask.service === "agents") return agentsUse(deps.session, desk, ask)
  if (ask.email === undefined) return overviewAsks(desk, ask)[ask.service]()
  return since === undefined ? "not-found" : personAsks(desk, ask.email, since)[ask.service]()
}

async function wholeOverview(
  deps: AdminDeps,
  desk: AdminDesk,
  viewer: string | undefined,
  ask: OverviewAsk,
): Promise<AdminOverviewAnswer | "not-found"> {
  const page = await adminOverview(deps, viewer, ask)
  if (page === "not-found") return page
  const { returning, bars, ...totals } = page
  const asks = overviewAsks(desk, ask)
  const [feedback, sentry, posthog, visits, github, intercom] = await Promise.all([
    linked(desk, page.feedback),
    asks.sentry(),
    asks.posthog(),
    asks.visits(),
    asks.github(),
    asks.intercom(),
  ])
  return { ...totals, feedback, sentry, posthog, visits, github, intercom, returning, bars }
}

function stateOf(source: AdminSource<AdminTimelineEntry[]>) {
  return source.state === "live" ? { state: source.state } : source
}

async function wholePerson(
  deps: AdminDeps,
  desk: AdminDesk,
  viewer: string | undefined,
  ask: { readonly hideTeam: boolean; readonly email: string },
): Promise<AdminPersonAnswer | "not-found"> {
  const page = await adminPerson(deps, viewer, ask)
  if (page === "not-found") return page
  const asks = personAsks(desk, page.person.email, new Date(page.timeline.since))
  const sent = page.timeline.entries.flatMap((entry) =>
    entry.kind === "feedback" ? [{ issue: entry.issue ?? null }] : [],
  )
  const [links, sentry, posthog, intercom] = await Promise.all([
    linksOf(desk, sent),
    asks.sentry(),
    asks.posthog(),
    asks.intercom(),
  ])
  const told = [sentry, posthog, intercom].flatMap((source) => (source.state === "live" ? source.data : []))
  return {
    ...page,
    timeline: joinTimeline(page.timeline, told, links),
    services: { sentry: stateOf(sentry), posthog: stateOf(posthog), intercom: stateOf(intercom) },
  }
}

async function wholeHealth(
  deps: AdminDeps,
  desk: AdminDesk,
  viewer: string | undefined,
): Promise<AdminHealthAnswer | "not-found"> {
  const page = await adminHealth(deps, viewer)
  if (page === "not-found") return page
  const asks = healthAsks(desk)
  const [sentry, posthog, github, intercom, linear] = await Promise.all([
    asks.sentry(),
    asks.posthog(),
    asks.github(),
    asks.intercom(),
    asks.linear(),
  ])
  return { ...page, sentry, posthog, github, intercom, linear }
}

async function wholeStorage(
  deps: AdminDeps,
  desk: AdminDesk,
  viewer: string | undefined,
): Promise<AdminStorageAnswer | "not-found"> {
  const [page, posthog] = await Promise.all([adminStorage(deps, viewer), posthogStorage(desk)])
  return page === "not-found" ? page : { ...page, posthog }
}

async function wholeFeedback(
  deps: AdminDeps,
  desk: AdminDesk,
  viewer: string | undefined,
  ask: { readonly hideTeam: boolean },
): Promise<AdminLinkedFeedback | "not-found"> {
  const page = await adminFeedback(deps, viewer, ask)
  if (page === "not-found") return page
  const [open, handled] = await Promise.all([linked(desk, page.open.items), linked(desk, page.handled.items)])
  return { ...page, open: { ...page.open, items: open }, handled: { ...page.handled, items: handled } }
}

export function adminReads(given: Omit<AdminDeps, "desk">, desk: AdminDesk | undefined) {
  return (email: string) => {
    if (!isAdmin(desk, email)) return undefined
    const deps = { ...given, desk }
    return (ask: AdminAgentAsk): Promise<AdminAgentAnswer | "not-found"> =>
      ask.view === "person"
        ? wholePerson(deps, desk, email, ask)
        : ask.view === "people"
          ? adminPeople(deps, email, ask)
          : ask.view === "feedback"
            ? wholeFeedback(deps, desk, email, ask)
            : ask.view === "aira"
              ? adminAiraView(deps, email, ask)
              : ask.view === "health"
                ? wholeHealth(deps, desk, email)
                : ask.view === "storage"
                  ? wholeStorage(deps, desk, email)
                  : ask.view === "agents"
                    ? wholeAgents(deps, desk, email, ask)
                    : ask.view === "changes"
                      ? adminChanges(deps, email)
                      : ask.view === "waitlist"
                        ? adminWaitlist(deps, email, ask)
                        : wholeOverview(deps, desk, email, ask)
  }
}
