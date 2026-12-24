import { joinTimeline, type AdminTimeline, type AdminTimelineEntry } from "@airdesign/catalog"
import {
  Bot,
  Coins,
  Download,
  FilePlus2,
  Gauge,
  LifeBuoy,
  MessageSquareQuote,
  Pencil,
  Play,
  Plug,
  Sparkles,
  TriangleAlert,
  Unplug,
  UserPlus,
  type LucideIcon,
} from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { adminCopy } from "@/copy/admin-copy"
import { adminHandledBy } from "@/copy/admin-feedback-copy"
import {
  timelineBefore,
  timelineClock,
  timelineCopy,
  timelineDay,
  timelineLeftOut,
  timelineQuiet,
  timelineWaiting,
  timelineWords,
} from "@/copy/admin-timeline-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"
import { AdminLink, AdminPanel, AdminQuiet } from "./admin-parts"
import type { PersonServices } from "./admin-services"
import { dayStart, isTrouble, PresenceStrip } from "./admin-presence"

const icons = {
  "signed up": UserPlus,
  files: FilePlus2,
  edits: Pencil,
  agent: Bot,
  aira: Sparkles,
  connected: Plug,
  disconnected: Unplug,
  credits: Coins,
  feedback: MessageSquareQuote,
  did: Gauge,
  error: TriangleAlert,
  replay: Play,
  support: LifeBuoy,
} satisfies Record<AdminTimelineEntry["kind"], LucideIcon>

const iconOf = (entry: AdminTimelineEntry): LucideIcon =>
  entry.kind === "did" && entry.what === "exported" ? Download : icons[entry.kind]

const firstShown = 100
const moreShown = 200
const quietDays = 7

type Day = { readonly start: number; readonly entries: AdminTimelineEntry[] }

function byDay(entries: readonly AdminTimelineEntry[]): Day[] {
  const days: Day[] = []
  for (const entry of entries) {
    const start = dayStart(Date.parse(entry.at))
    const last = days.at(-1)
    if (last?.start === start) last.entries.push(entry)
    else days.push({ start, entries: [entry] })
  }
  return days
}

const daysBetween = (later: number, earlier: number) => Math.round((later - earlier) / 86_400_000)

function Quiet({ days, ongoing = false }: { days: number; ongoing?: boolean }) {
  return days < quietDays ? null : (
    <p className={cn(adminText.dense, "rounded-lg border border-dashed border-line px-3 py-2")}>
      {timelineQuiet(days, ongoing)}
    </p>
  )
}

function Entry({ entry }: { entry: AdminTimelineEntry }) {
  const { title, detail } = timelineWords(entry)
  const Icon = iconOf(entry)
  const trouble = isTrouble(entry)
  const href = entry.kind === "error" || entry.kind === "replay" || entry.kind === "support" ? entry.link : undefined
  return (
    <li data-entry={entry.kind} className="flex gap-3 py-1.5">
      <time dateTime={entry.at} className={cn(adminText.dense, "w-10 shrink-0 pt-0.5 tabular-nums")}>
        {timelineClock(entry.at)}
      </time>
      <Icon
        aria-hidden="true"
        className={cn("mt-0.5 size-4 shrink-0", trouble ? "text-danger-text" : "text-muted-foreground")}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          {href === undefined ? (
            <span className={cn(adminText.body, "[overflow-wrap:anywhere]", trouble && "text-danger-text")}>
              {title}
            </span>
          ) : (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className={cn(
                adminText.body,
                "[overflow-wrap:anywhere] underline decoration-line underline-offset-4 hover:decoration-current",
                trouble && "text-danger-text",
              )}
            >
              {title}
            </a>
          )}
          {detail === undefined ? null : (
            <span className={cn(adminText.dense, "[overflow-wrap:anywhere] tabular-nums")}>{detail}</span>
          )}
          {entry.kind === "feedback" && entry.link !== null ? (
            <AdminLink href={entry.link}>{timelineCopy.linear}</AdminLink>
          ) : null}
        </div>
        {entry.kind === "feedback" ? (
          <blockquote
            dir="auto"
            className={cn(
              adminText.body,
              "mt-1.5 max-w-[70ch] rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]",
            )}
          >
            {entry.text}
          </blockquote>
        ) : null}
        {entry.kind === "feedback" && entry.handled !== undefined ? (
          <p className={cn(adminText.dense, "mt-1 [overflow-wrap:anywhere]")}>{adminHandledBy(entry.handled)}</p>
        ) : null}
      </div>
    </li>
  )
}

const names = ["posthog", "sentry", "intercom"] as const

function useJoined(timeline: AdminTimeline, services: PersonServices): AdminTimeline {
  const [settled, setSettled] = useState(false)
  const sources = names.map((name) => services[name].source)
  const answered = sources.every((source) => source.state !== "waiting")
  if (answered && !settled) setSettled(true)
  const told = answered || settled ? sources.flatMap((source) => (source.state === "live" ? source.data : [])) : []
  return joinTimeline(timeline, told, services.links)
}

function Services({ services }: { services: PersonServices }) {
  const states = {
    posthog: services.posthog.source,
    sentry: services.sentry.source,
    intercom: services.intercom.source,
  }
  const waiting = timelineWaiting(states)
  const leftOut = timelineLeftOut(states)
  const failed = names.filter((name) => ["unreachable", "unanswered"].includes(states[name].state))
  return (
    <div role="status" className={cn(adminText.dense, "mt-3 flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1")}>
      {waiting === undefined ? null : <span>{waiting}</span>}
      {leftOut === undefined ? null : <span>{leftOut}</span>}
      {failed.length === 0 ? null : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="relative max-md:after:absolute max-md:after:-inset-2"
          onClick={() => {
            for (const name of failed) services[name].again()
          }}
        >
          {adminCopy.tryAgain}
        </Button>
      )}
    </div>
  )
}

export function TimelinePanel({ timeline: stored, services }: { timeline: AdminTimeline; services: PersonServices }) {
  const [shown, setShown] = useState(firstShown)
  const timeline = useJoined(stored, services)
  const { entries, now, cut } = timeline
  const days = byDay(entries.slice(0, shown))
  const today = dayStart(Date.parse(now))
  const all = shown >= entries.length
  const since = dayStart(Date.parse(timeline.since))
  const before = <AdminQuiet>{timelineBefore(timelineDay(since, Date.parse(now)))}</AdminQuiet>
  const older = days.findIndex((day) => day.start < since)
  return (
    <AdminPanel title={timelineCopy.timeline}>
      <PresenceStrip timeline={timeline} />
      <Services services={services} />
      <div className="mt-5 flex flex-col gap-5 border-t border-line pt-5">
        {days.length === 0 ? <AdminQuiet>{timelineCopy.empty}</AdminQuiet> : null}
        {days.map((day, at) => (
          <div key={day.start} className="flex flex-col gap-5">
            <Quiet days={daysBetween(days[at - 1]?.start ?? today, Math.max(day.start, since))} ongoing={at === 0} />
            {at === older ? before : null}
            <div>
              <h3 className={cn(adminText.dense, "font-medium")}>{timelineDay(day.start, Date.parse(now))}</h3>
              <ul className="mt-1">
                {day.entries.map((entry, index) => (
                  <Entry key={`${entry.kind}${entry.at}${index}`} entry={entry} />
                ))}
              </ul>
            </div>
          </div>
        ))}
        {all ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start max-md:h-11"
            onClick={() => setShown(shown + moreShown)}
          >
            {timelineCopy.earlier}
          </Button>
        )}
        {all && cut && older === -1 ? before : null}
      </div>
    </AdminPanel>
  )
}
