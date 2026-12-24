import { adminDate, adminPlural, adminStamp, adminWhen } from "./admin-copy"

type Reason = "refused" | "slow" | "limited" | "unexpected" | "down"
type Service = "sentry" | "posthog" | "github" | "intercom" | "linear"

export const adminHealthCopy = {
  health: "Health",
  names: { sentry: "Sentry", posthog: "PostHog", github: "GitHub", intercom: "Intercom", linear: "Linear" },
  uses: {
    sentry: "Errors",
    posthog: "Server pauses and what people use",
    github: "Deploys and checks",
    intercom: "Support conversations",
    linear: "Links from feedback to its issue",
  },
  states: {
    live: "live",
    off: "not connected",
    waiting: "checking",
    unanswered: "couldn’t check",
    refused: "key refused",
    slow: "too slow",
    limited: "rate limited",
    unexpected: "unexpected answer",
    down: "not answering",
  },
  checking: "Checking…",
  good: "AirDesign is working",
  partly: "Nothing wrong found, but some checks couldn’t run",
  look: "needs a look",
  running: "Running now",
  newErrors: "New errors",
  since: { deploy: "since this version went live", start: "since this server started" },
  database: "Couldn’t read AirDesign’s database",
  longestToday: "Longest pause today",
  noPauses: "none reported yet",
  services: "Linked services",
  noServices: "None",
  allConnected: "all connected",
  errors: "Errors",
  noErrors: "No unresolved errors.",
  startedAfter: { deploy: "new since this deploy", start: "new since the server started" },
  pausesTitle: "Longest server pause, per day",
  pausesWhy: "Everyone waits during a pause, and notices one past 2 seconds. Days are UTC.",
  noLongPause: "No pause passed 2 s in these two weeks.",
  noReport: "nothing reported",
  noReports: "The server reported no pauses in these two weeks, not even short ones.",
  deploys: "Deploys",
  noDeploy: "No deploys yet.",
  unknownDeploy: "GitHub has no finished deploy of this version.",
  noVersion: "This server wasn’t built from a commit, so its deploy can’t be found.",
  unavailable: "n/a",
} as const

const keys: Record<Service, string> = {
  sentry: "SENTRY_READ_TOKEN",
  posthog: "POSTHOG_READ_KEY",
  github: "GITHUB_READ_TOKEN",
  intercom: "INTERCOM_ACCESS_TOKEN",
  linear: "LINEAR_API_KEY",
}

export function adminFault(service: Service, reason: Reason): string {
  const name = adminHealthCopy.names[service]
  switch (reason) {
    case "refused":
      return `${name} refused the key in ${keys[service]}.`
    case "slow":
      return `${name} took too long to answer.`
    case "limited":
      return `${name} is limiting how often AirDesign asks. Try again in a few minutes.`
    case "unexpected":
      return `${name} sent an answer AirDesign can’t read. Check its settings.`
    case "down":
      return `${name} isn’t answering.`
  }
}

export function adminLastWorked(worked: string | null): string {
  return worked === null ? "It hasn’t worked since this server started." : `It last worked on ${adminWhen(worked)}.`
}

export function adminUnanswered(service: Service): string {
  return `AirDesign couldn’t check ${adminHealthCopy.names[service]}. Try again.`
}

export function adminLook(count: number): string {
  return `${adminPlural(count, "thing")} ${count === 1 ? "needs" : "need"} a look`
}

export function adminChecked(at: string): string {
  return `Checked ${adminStamp(at)}`
}

export function adminCommit(commit: string): string {
  return commit.slice(0, 7)
}

export function adminLiveSince(version: string, at: string): string {
  return `version ${version}, live since ${adminWhen(at)}`
}

export function adminStartedAt(version: string, at: string): string {
  return `version ${version}, started ${adminWhen(at)}`
}

export function adminNextDeploy(commit: string, state: "live" | "running" | "failed"): string {
  if (state === "live") return `${adminCommit(commit)} is live, but this server still runs this one`
  return state === "running"
    ? `${adminCommit(commit)} is being deployed`
    : `the deploy of ${adminCommit(commit)} failed after it`
}

export function adminPause(milliseconds: number): string {
  return milliseconds < 1_000 ? `${milliseconds} ms` : `${(milliseconds / 1_000).toFixed(1)} s`
}

export function adminPastTwo(count: number): string {
  return count === 0 ? "none past 2 s" : `${count} past 2 s`
}

export function adminPauseDay(day: string, longest: number | null, held: number): string {
  if (longest === null) return `${adminDate(day)}, ${adminHealthCopy.noReport}`
  return `${adminDate(day)}, ${adminPause(longest)}${held === 0 ? "" : `, ${adminPastTwo(held)}`}`
}

export function adminPausePeriod(first: string, last: string, longest: number | null): string {
  const words = longest === null ? adminHealthCopy.noReport : `longest ${adminPause(longest)}`
  return `${adminDate(first)} to ${adminDate(last)}, ${words}`
}

export function adminPauseCause(at: string, lasted: number, route: string, tool: string | null): string {
  const during = route === "none" ? "" : ` during ${route.replace(/^any /, "")}`
  return `${adminWhen(at)}: ${adminPause(lasted)}${during}${tool === null ? "" : `, ${tool}`}`
}

export function adminWorking(working: number, connected: number): string {
  return `${working} of ${connected}`
}

export function adminNotConnected(services: readonly Service[]): string {
  const names = services.map((service) => adminHealthCopy.names[service])
  const last = names.pop()
  if (last === undefined) return adminHealthCopy.allConnected
  return names.length === 0 ? `${last} isn’t connected` : `${names.join(", ")} and ${last} aren’t connected`
}

export function adminTryAgain(service: Service): string {
  return `Try again: ${adminHealthCopy.names[service]}`
}

export function adminNewCount(count: number): string {
  return `${count} new`
}

export function adminErrorNote(people: number, events: number): string {
  return `${adminPlural(people, "person", "people")}, ${adminPlural(events, "event")}`
}

export function adminDeployLine(commit: string, state: "live" | "running" | "failed"): string {
  const words = { live: "is live", running: "is being deployed", failed: "failed to deploy" }
  return `${adminCommit(commit)} ${words[state]}`
}

export function adminDeployNote(at: string, state: "live" | "running" | "failed"): string {
  return state === "failed" ? `${adminWhen(at)}. The version before it kept running.` : `Since ${adminWhen(at)}`
}
