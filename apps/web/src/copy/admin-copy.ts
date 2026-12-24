import { creditAmount } from "./credits-copy"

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
const wholeDollars = new Intl.NumberFormat("en", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
const monthName = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" })

export const adminCopy = {
  admin: "Admin",
  brand: "AirDesign",
  overview: "Overview",
  needsYou: "Needs you",
  nobodyNeedsYou:
    "Nobody needs you right now. People show here when they send feedback, get stuck or stop coming back.",
  thisWeek: "this week",
  people: "People",
  sources: "Sources",
  database: "Database",
  sourceNames: { sentry: "Sentry", posthog: "PostHog", github: "GitHub", intercom: "Intercom" },
  tryAgain: "Try again",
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
  nobody: "No one has signed up yet.",
  copyEmail: "Copy email",
  stage: "Stage",
  stages: { new: "New", active: "Active", quiet: "Quiet", "never-started": "Never started" },
  stageMeans: {
    new: "Signed up in the last week",
    active: "Here in the last 14 days",
    quiet: "Made a file, then away for 14 days or more",
    "never-started": "Signed up over a day ago and has no file",
  },
  everyone: "All",
  usesAira: "Uses Aira",
  hasAgent: "Has an agent",
  activeDays: "Active days",
  activeDaysMean: "Days active in the last 30",
  sortBy: "Sort by",
  nobodyFits: "No one fits these filters.",
  clearFilters: "Clear filters",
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
  addCredits: "Add credits",
  amount: "Amount",
  customAmount: "Custom amount in dollars",
  optional: "(optional)",
  balanceAfter: "Balance after",
  adding: "Adding…",
  undo: "Undo",
  takeBack: "Take back",
  takingBack: "Taking back…",
  usageReset: "Usage reset",
  noCreditHistory: "No credits added yet.",
  spent: "They already spent these credits, so there’s nothing left to take back.",
  entryGone: "This addition is no longer on file. Reload the page to see the current history.",
  creditFailed: "Unable to change credits. Check your connection and try again.",
} as const

type AdminNeedLine =
  | { readonly kind: "feedback"; readonly from: "person" | "agent"; readonly count: number }
  | { readonly kind: "aira-failed"; readonly count: number }
  | { readonly kind: "allowance"; readonly spent: number; readonly allowed: number; readonly credits: number }
  | { readonly kind: "never-started"; readonly at: string }
  | { readonly kind: "quiet"; readonly at: string; readonly days: number }

export function adminNeed(need: AdminNeedLine): string {
  switch (need.kind) {
    case "feedback": {
      const sender = need.from === "agent" ? "Their agent sent feedback" : "Sent feedback"
      return need.count === 1 ? sender : `${sender} ${need.count} times in the last week`
    }
    case "aira-failed":
      return `Aira couldn’t answer ${need.count === 1 ? "once" : `${need.count} times`} in the last week`
    case "allowance":
      return `Used ${adminMoney(need.spent)} of ${adminMoney(need.allowed)} for Aira this week, with ${creditAmount(need.credits)} in credits`
    case "never-started":
      return `Signed up ${adminDay(need.at)} and has no deck`
    case "quiet":
      return `Was active on ${need.days} days, then stopped on ${adminDay(need.at)}`
  }
}

export function adminQuote(words: string): string {
  return `“${words}”`
}

export function adminShowMore(shown: number, total: number): string {
  return shown < total ? `Show the first ${shown}` : `Show all ${total}`
}

export function adminPreset(cents: number): string {
  return wholeDollars.format(cents / 100)
}

export function adminAmountLimit(most: number): string {
  return `Up to ${adminPreset(most)} at a time.`
}

export function adminAmountWrong(most: number): string {
  return `Enter an amount from $0.01 to ${adminPreset(most)}.`
}

export function adminAddFor(name: string): string {
  return `Add credits for ${name}`
}

export function adminAddDetail(email: string, cents: number): string {
  return `${email}, balance ${creditAmount(cents)}`
}

export function adminNoteFor(name: string): string {
  return `Note for ${name}`
}

export function adminNoteHint(name: string): string {
  return `${name} sees this note.`
}

export function adminAddButton(cents: number | undefined): string {
  return cents === undefined ? adminCopy.addCredits : `Add ${creditAmount(cents)}`
}

export function adminTheySee(name: string): string {
  return `${name} sees each addition in Credits, with your note. You can take back what they haven’t spent.`
}

export function adminAdded(cents: number, name: string): string {
  return `Added ${creditAmount(cents)} to ${name}’s credits`
}

export function adminAddedBy(by: string): string {
  return `Added by ${by}`
}

export function adminTakenBackBy(by: string): string {
  return `Taken back by ${by}`
}

export function adminCreditLeft(cents: number): string {
  return `${creditAmount(cents)} left to take back`
}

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

export function adminFeedbackFrom(email: string, from: "person" | "agent", at: string): string {
  return `${from === "agent" ? `An agent of ${email}` : email}, ${adminWhen(at)}`
}

export function adminOff(source: string): { before: string; after: string } {
  return { before: `${source} isn't connected. Set`, after: "on the server to show it here." }
}

export function adminAsking(source: string): string {
  return `Asking ${source}`
}

export function adminPeopleCount(shown: number, all: number): string {
  return shown === all ? adminPlural(all, "person", "people") : `${shown} of ${adminPlural(all, "person", "people")}`
}

export function adminCopyEmails(count: number): string {
  return `Copy ${adminPlural(count, "email")}`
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
