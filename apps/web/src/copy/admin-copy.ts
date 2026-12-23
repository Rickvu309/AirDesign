const dollars = new Intl.NumberFormat("en", { style: "currency", currency: "USD" })
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" })
const dayMonthUtc = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
const dayTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})
const stamp = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
})
const monthName = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" })

export const adminCopy = {
  admin: "Admin",
  brand: "AirDesign",
  overview: "Overview",
  people: "People",
  sources: "Sources",
  database: "Database",
  sourceNames: { sentry: "Sentry", posthog: "PostHog", github: "GitHub", intercom: "Intercom" },
  live: "live",
  off: "not connected",
  unreachable: "couldn't reach",
  sentryUnreachable: "Couldn't reach Sentry",
  hideTeam: "Hide team and test accounts",
  open: "Open",
  activePeople: "Active this week",
  editedDeck: "edited a deck",
  decksMade: "Decks made",
  connectedAgent: "Connected their agent",
  noneYet: "none yet",
  weeksTitle: "People who edited a deck, per week",
  soFar: "so far",
  funnelTitle: "From sign-up to their own agent",
  signedUp: "Signed up",
  madeDeck: "Made a deck",
  usedAira: "Used Aira",
  connectedOwn: "Connected their own agent",
  errors: "Errors",
  noErrors: "No unresolved errors.",
  isNew: "new",
  product: "Product",
  exports: "PDF exports this week",
  toolCalls: "agent tool calls",
  topTool: "Most used agent tool",
  noTool: "No agent tool calls yet.",
  shipping: "Shipping",
  lastDeploy: "Last deploy",
  noDeploy: "No deploys yet.",
  checks: "Checks on main",
  noChecks: "No check runs yet.",
  feedback: "Feedback from the app",
  noFeedback: "No feedback yet. What people send from the editor lands here.",
  linearIssue: "Linear issue",
  support: "Support conversations",
  noConversations: "No open conversations.",
  search: "Search name or email",
  person: "Person",
  lastActive: "Last active",
  decks: "Decks",
  slides: "Slides",
  airaTurns: "Aira turns",
  airaCost: "Aira cost",
  theirAgents: "Their agents",
  beforeDates: "before dates were kept",
  newestFirst: "newest activity first",
  nobody: "No one has signed up yet.",
  copyEmail: "Copy email",
  copied: "Copied",
  errorsMonth: "Errors, 30 days",
  activity: "Activity",
  noActivity: "No activity yet.",
  credits: "Credits",
  balance: "balance",
  airaWeek: "Aira this week",
  noAgents: "No agents connected.",
  replays: "Session replays",
  noReplays: "No session replays yet.",
  events: "Recent events",
  pageFailed: "Unable to load this page. Check your connection and try again.",
  noPerson: "No one has this email.",
  none: "n/a",
} as const

export function adminMoney(nanodollars: number): string {
  return dollars.format(nanodollars / 1_000_000_000)
}

export function adminDay(iso: string): string {
  return dayMonth.format(Date.parse(iso))
}

export function adminDate(day: string): string {
  return dayMonthUtc.format(Date.parse(`${day}T00:00:00Z`))
}

export function adminWhen(iso: string): string {
  return dayTime.format(Date.parse(iso))
}

export function adminStamp(iso: string): string {
  return stamp.format(Date.parse(iso))
}

export function adminCostTitle(month: string): string {
  return `Aira cost in ${monthName.format(Date.parse(`${month}-01T00:00:00Z`))}`
}

export function adminWithOwnUse(nanodollars: number): string {
  return `${adminMoney(nanodollars)} with your own use`
}

export function adminThisWeek(count: number): string {
  return count > 0 ? `+${count} this week` : "none new this week"
}

export function adminHidden(count: number): string {
  return `${adminCopy.hideTeam} (${count})`
}

export function adminUnresolved(count: number): string {
  return `${count} unresolved`
}

export function adminOpenCount(count: number): string {
  return `${count} open`
}

export function adminPlural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}

export function adminShare(count: number, total: number): string {
  return `${count} (${total === 0 ? 0 : Math.round((count / total) * 100)}%)`
}

export function adminFunnelNote(signedUp: number, madeDeck: number, connected: number): string {
  return `${madeDeck} of ${signedUp} made a deck. ${connected} connected their own agent.`
}

export function adminWeekBar(day: string, people: number, partial: boolean): string {
  return `Week of ${adminDate(day)}: ${adminPlural(people, "person", "people")}${partial ? ` ${adminCopy.soFar}` : ""}`
}

export function adminChecks(passed: number, total: number): string {
  return `${passed} of the last ${total} runs passed`
}

export function adminToolShare(name: string, share: number): string {
  return `${name}, ${Math.round(share * 100)}% of calls`
}

export function adminOff(source: string): { before: string; after: string } {
  return { before: `${source} isn't connected. Set`, after: "on the server to show it here." }
}

export function adminUnreachable(source: string): string {
  return `Couldn't reach ${source}. The rest of the page is current.`
}

export function adminPeopleCount(count: number): string {
  return `${adminPlural(count, "person", "people")}, ${adminCopy.newestFirst}`
}

export function adminNoMatch(search: string): string {
  return `No one matches “${search}”.`
}

export function adminSignedUp(iso: string | null): string {
  return `signed up ${iso === null ? adminCopy.beforeDates : adminDay(iso)}`
}

export function adminLastActive(iso: string | null): string {
  return `last active ${iso === null ? "never" : adminWhen(iso)}`
}

export function adminConnected(iso: string | null): string {
  return `connected ${iso === null ? adminCopy.beforeDates : adminDay(iso)}`
}

export function adminSpentOf(spent: number, allowed: number): string {
  return `${adminMoney(spent)} of ${adminMoney(allowed)}`
}

export function adminMinutes(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min`
}

type AdminActivityLine = {
  readonly kind: "aira" | "edits" | "agent" | "connected" | "decks"
  readonly count: number
  readonly cost?: number | undefined
  readonly agent?: string | undefined
}

export function adminActivity(line: AdminActivityLine): string {
  switch (line.kind) {
    case "edits":
      return adminPlural(line.count, "deck edit")
    case "aira":
      return `${adminPlural(line.count, "Aira turn")}${line.cost === undefined ? "" : `, ${adminMoney(line.cost)}`}`
    case "agent":
      return `${line.agent ?? "An agent"}: ${adminPlural(line.count, "run")}`
    case "connected":
      return `Connected ${line.agent ?? "an agent"}`
    case "decks":
      return `Made ${adminPlural(line.count, "deck")}`
  }
}
