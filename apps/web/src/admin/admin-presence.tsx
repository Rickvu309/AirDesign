import { timelineDays, type AdminTimeline, type AdminTimelineEntry } from "@airdesign/catalog"
import {
  timelineCopy,
  timelineDay,
  timelineHere,
  timelineMonth,
  timelinePresence,
  type TimelinePresence,
} from "@/copy/admin-timeline-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"

type Mark = "here" | "agent" | "shared" | "made" | "none"
type Day = { readonly start: number; readonly state: TimelinePresence; readonly trouble: boolean }

const marks = {
  "signed up": "here",
  edits: "here",
  aira: "here",
  feedback: "here",
  did: "here",
  replay: "here",
  agent: "agent",
  files: "made",
  connected: "none",
  disconnected: "none",
  credits: "none",
  error: "none",
  support: "none",
} satisfies Record<AdminTimelineEntry["kind"], Mark>

export function dayStart(at: number, back = 0): number {
  const day = new Date(at)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - back).getTime()
}

export function isTrouble(entry: AdminTimelineEntry): boolean {
  return entry.kind === "error" || (entry.kind === "aira" && entry.outcome === "failed")
}

function daysOf(entry: AdminTimelineEntry): number[] {
  const last = dayStart(Date.parse("until" in entry ? entry.until : entry.at))
  const days = [dayStart(Date.parse(entry.at))]
  for (let next = dayStart(days[0] ?? last, -1); next <= last; next = dayStart(next, -1)) days.push(next)
  return days
}

const markOf = (entry: AdminTimelineEntry): Mark =>
  (entry.kind === "edits" || entry.kind === "agent") && entry.shared ? "shared" : marks[entry.kind]

function stateOf(seen: ReadonlySet<Mark>): TimelinePresence {
  if (seen.has("here")) return "here"
  if (seen.has("agent")) return "agent"
  if (seen.has("shared")) return "shared"
  return seen.has("made") ? "here" : "none"
}

function presenceOf(timeline: AdminTimeline): Day[] {
  const days = new Map<number, AdminTimelineEntry[]>()
  for (const entry of timeline.entries)
    for (const start of daysOf(entry)) days.set(start, [...(days.get(start) ?? []), entry])
  const now = Date.parse(timeline.now)
  return Array.from({ length: timelineDays }, (_, at) => {
    const start = dayStart(now, timelineDays - 1 - at)
    const entries = days.get(start) ?? []
    const leftOut = timeline.cut && start <= Date.parse(timeline.since)
    return {
      start,
      state: leftOut ? "unknown" : stateOf(new Set(entries.map(markOf))),
      trouble: entries.some(isTrouble),
    }
  })
}

const fill = {
  here: "bg-primary",
  agent: "bg-primary/30",
  shared: "border border-primary/40",
  none: "bg-line",
  unknown: "border border-dashed border-faint",
} satisfies Record<Day["state"], string>

function Key({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("shrink-0", className)} />
      {children}
    </span>
  )
}

export function PresenceStrip({ timeline }: { timeline: AdminTimeline }) {
  const days = presenceOf(timeline)
  const has = (state: TimelinePresence) => days.filter((day) => day.state === state).length
  const words = timelineHere(has("here"), timelineDays - has("unknown"))
  return (
    <div>
      <p className={adminText.body}>{words}</p>
      <div role="img" aria-label={words} className="mt-3 flex gap-px sm:gap-0.5">
        {days.map((day) => (
          <div
            key={day.start}
            data-presence={day.state}
            title={timelinePresence(timelineDay(day.start, Date.parse(timeline.now)), day.state, day.trouble)}
            className="min-w-0 flex-1"
          >
            <div className={cn("h-7 rounded-xs", fill[day.state])} />
            <div className={cn("mx-auto mt-1 size-1 rounded-full", day.trouble && "bg-negative")} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className={cn(adminText.dense, "relative mt-1 h-4")}>
        {days.map((day, at) =>
          new Date(day.start).getDate() === 1 ? (
            <span key={day.start} className="absolute" style={{ insetInlineStart: `${(at / timelineDays) * 100}%` }}>
              {timelineMonth(day.start)}
            </span>
          ) : null,
        )}
      </div>
      <div aria-hidden="true" className={cn(adminText.dense, "mt-3 flex flex-wrap gap-x-4 gap-y-1")}>
        <Key className={cn("size-2.5 rounded-xs", fill.here)}>{timelineCopy.here}</Key>
        <Key className={cn("size-2.5 rounded-xs", fill.agent)}>{timelineCopy.agentOnly}</Key>
        {has("shared") === 0 ? null : (
          <Key className={cn("size-2.5 rounded-xs", fill.shared)}>{timelineCopy.sharedOnly}</Key>
        )}
        <Key className="size-1.5 rounded-full bg-negative">{timelineCopy.trouble}</Key>
      </div>
    </div>
  )
}
