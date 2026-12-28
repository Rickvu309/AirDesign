import type { AdminPersonView, AdminReason, AdminTimelineEntry } from "@airdesign/catalog"
import { adminWho } from "./admin-changes-copy"
import { adminCopy, adminMoney, adminPlural } from "./admin-copy"
import { adminHealthCopy } from "./admin-health-copy"
import { creditAmount } from "./credits-copy"

type Entry<Kind extends AdminTimelineEntry["kind"]> = Extract<AdminTimelineEntry, { kind: Kind }>
type EntryWords = { readonly title: string; readonly detail?: string | undefined }

const dayName = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" })
const dayYear = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const month = new Intl.DateTimeFormat("en-GB", { month: "short" })

export const timelineCopy = {
  timeline: "Timeline",
  empty: "Nothing has happened here yet.",
  earlier: "Show earlier",
  here: "Seen",
  agentOnly: "Only their agent",
  sharedOnly: "Only a shared file changed",
  sharedBy: ", by them or someone they share with",
  trouble: "An error or a failed Aira turn",
  previous: "Previous person",
  next: "Next person",
  linear: adminCopy.linearIssue,
  opensReplay: "Watch the replay",
} as const

export function timelineDay(at: number, now: number): string {
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear()
  return (sameYear ? dayName : dayYear).format(at)
}
export const timelineClock = (at: string) => clock.format(Date.parse(at))
export const timelineMonth = (at: number) => month.format(at)

function timelineLength(milliseconds: number): string {
  const minutes = Math.max(1, Math.round(milliseconds / 60_000))
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`
}

const lasted = (entry: { at: string; until: string }) => timelineLength(Date.parse(entry.until) - Date.parse(entry.at))

const airaWords = {
  finished: "finished",
  failed: "failed",
  "cut short": "cut short",
  running: "still running",
} satisfies Record<Entry<"aira">["outcome"], string>

const productWords = { deck: "deck", page: "page", motion: "video" } satisfies Record<Entry<"files">["product"], string>

const didWords = {
  exported: "Exported a file",
  "reached the Aira limit": "Used up the week’s Aira allowance",
} satisfies Record<Entry<"did">["what"], string>

const creditWords = {
  added: "of credits added",
  "taken back": "of credits taken back",
  reset: "of credits spent on a new Aira week",
} satisfies Record<Entry<"credits">["change"], string>

const said: { readonly [Kind in AdminTimelineEntry["kind"]]: (entry: Entry<Kind>) => EntryWords } = {
  "signed up": () => ({ title: "Signed up" }),
  files: (entry) => ({ title: `Made ${adminPlural(entry.count, productWords[entry.product])}` }),
  edits: (entry) => ({
    title: entry.shared
      ? `${adminPlural(entry.files, "shared file")} edited`
      : `Edited ${adminPlural(entry.files, "file")}`,
    detail: `${adminPlural(entry.count, "edit")}, ${lasted(entry)}${entry.shared ? timelineCopy.sharedBy : ""}`,
  }),
  agent: (entry) => ({
    title: `${entry.agent} edited ${adminPlural(entry.files, entry.shared ? "shared file" : "file")}`,
    detail: `${adminPlural(entry.count, "run")}, ${lasted(entry)}${entry.shared ? timelineCopy.sharedBy : ""}`,
  }),
  aira: (entry) => ({
    title: `${adminPlural(entry.count, "Aira turn")} ${airaWords[entry.outcome]}`,
    detail:
      entry.outcome === "running"
        ? undefined
        : [...(entry.cost > 0 ? [adminMoney(entry.cost)] : []), lasted(entry)].join(", "),
  }),
  connected: (entry) => ({ title: `Connected ${entry.agent}` }),
  disconnected: (entry) => ({ title: `Disconnected ${entry.agent}` }),
  credits: (entry) => ({
    title: `${creditAmount(Math.abs(entry.cents))} ${creditWords[entry.change]}`,
    detail:
      [
        ...(entry.by === undefined ? [] : [`By ${adminWho(entry.by)}`]),
        ...(entry.note === undefined ? [] : [`“${entry.note}”`]),
      ].join(", ") || undefined,
  }),
  feedback: (entry) => ({ title: entry.sender === "agent" ? "Their agent sent feedback" : "Sent feedback" }),
  did: (entry) => ({ title: didWords[entry.what] }),
  error: (entry) => ({
    title: entry.title,
    detail: `Error in ${entry.project}${entry.count === 1 ? "" : `, ${entry.count} times`}`,
  }),
  replay: (entry) => ({ title: timelineCopy.opensReplay, detail: timelineLength(entry.seconds * 1_000) }),
  support: (entry) => ({ title: entry.title, detail: "Open support conversation" }),
}

export function timelineWords<Kind extends AdminTimelineEntry["kind"]>(entry: Entry<Kind>): EntryWords {
  return (said[entry.kind] as (entry: Entry<Kind>) => EntryWords)(entry)
}

export function timelineQuiet(days: number, ongoing: boolean): string {
  return ongoing ? `Nothing in the last ${days} days` : `Nothing for ${days} days`
}

export function timelineBefore(day: string): string {
  return `Events before ${day} aren’t shown`
}

export function timelineHere(here: number, days: number): string {
  return `Seen on ${here} of the last ${days} days`
}

const presenceWords = {
  here: timelineCopy.here,
  agent: timelineCopy.agentOnly,
  shared: timelineCopy.sharedOnly,
  none: "Not seen",
  unknown: "Not shown",
}
export type TimelinePresence = keyof typeof presenceWords

export function timelinePresence(day: string, state: TimelinePresence, trouble: boolean): string {
  const words = presenceWords[state]
  return `${day}: ${words}${trouble ? `. ${timelineCopy.trouble}` : ""}`
}

export function timelinePlace(place: number, total: number): string {
  return `${place} of ${total}`
}

export function personTotals(person: AdminPersonView["person"]): string {
  return [
    adminPlural(person.decks, "file"),
    adminPlural(person.slides, "slide or page", "slides and pages"),
    adminPlural(person.airaTurns, "Aira turn"),
    `${adminMoney(person.airaCost)} of Aira`,
  ].join(", ")
}

type ServiceState =
  | { readonly state: "live" | "off" | "waiting" | "unanswered" }
  | { readonly state: "unreachable"; readonly reason: AdminReason }
type ServiceStates = Record<"sentry" | "posthog" | "intercom", ServiceState>

const carried = {
  sentry: "errors",
  posthog: "replays, exports and allowance limits",
  intercom: "support conversations",
} satisfies Record<keyof ServiceStates, string>

const carriers = ["posthog", "sentry", "intercom"] as const

export function timelineWaiting(services: ServiceStates): string | undefined {
  const waiting = carriers.filter((name) => services[name].state === "waiting").map((name) => carried[name])
  return waiting.length === 0 ? undefined : `Loading ${waiting.join(", ")}…`
}

export function timelineLeftOut(services: ServiceStates): string | undefined {
  const missing = carriers.flatMap((name) => {
    const source = services[name]
    if (source.state === "live" || source.state === "waiting") return []
    const service = adminCopy.sourceNames[name]
    const why = adminHealthCopy.states[source.state === "unreachable" ? source.reason : source.state]
    return [`${carried[name]} (${source.state === "off" ? `${service} isn’t connected` : `${service}: ${why}`})`]
  })
  return missing.length === 0 ? undefined : `Left out: ${missing.join("; ")}.`
}
