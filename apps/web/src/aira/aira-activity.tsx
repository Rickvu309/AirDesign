import { useState } from "react"
import { EditorIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
import { cn } from "@/lib/class-names"
import type { AiraEvent } from "@/aira/aira-loop"
import { stepLine } from "@/aira/aira-steps"
import "./aira-activity.css"

export const airaActivityCopy = {
  waiting: airaCopy.thinking,
  writing: airaCopy.writing,
  tool: airaCopy.runningStep,
  next: airaCopy.thinking,
  stopped: airaCopy.requestStopped,
  reconnecting: airaCopy.reconnecting,
}

export type Activity = keyof typeof airaActivityCopy

export type ReplyActivity =
  | { readonly phase: Exclude<Activity, "tool">; readonly tool?: never }
  | { readonly phase: "tool"; readonly tool: string }

type ActivityEvent = AiraEvent | { readonly type: "running"; readonly id: string; readonly name: string }

const thinking: ReadonlySet<Activity> = new Set(["waiting", "writing", "next"])

export function airaActivityAfter(before: ReplyActivity | undefined, event: ActivityEvent): ReplyActivity | undefined {
  const previous: ReplyActivity | undefined = before?.phase === "reconnecting" ? { phase: "waiting" } : before
  switch (event.type) {
    case "ask":
    case "retry":
    case "add":
      return { phase: "waiting" }
    case "reply-dropped":
      return { phase: "reconnecting" }
    case "text":
      return previous?.phase === "tool" || previous?.phase === "writing" ? previous : { phase: "writing" }
    case "running":
      return stepLine(event.name, "working") === null ? previous : { phase: "tool", tool: event.id }
    case "answered":
    case "replied":
      return { phase: "next" }
    case "end":
      return event.end === "stopped" ? { phase: "stopped" } : undefined
    default:
      return previous
  }
}

const star = "M12 1.6c.43 2.37 1.63 3.57 4 4-2.37.43-3.57 1.63-4 4-.43-2.37-1.63-3.57-4-4 2.37-.43 3.57-1.63 4-4z"

function AiraMark({ moving }: { readonly moving: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      overflow="visible"
      className="shrink-0"
      aria-hidden="true"
      data-aira-mark="aira"
      data-moving={moving ? "" : undefined}
    >
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4.5 20.5 9.4 10.2" />
        <path d="M19.5 20.5 14.6 10.2" />
      </g>
      <path data-aira-star fill="currentColor" d={star} />
    </svg>
  )
}

function UnpluggedMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      overflow="visible"
      className="shrink-0"
      aria-hidden="true"
      data-aira-mark="unplugged"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g data-aira-plug>
        <path d="M2 12h3" />
        <rect x="5" y="8" width="5" height="8" rx="1.5" />
        <path d="M10 10h2M10 14h2" />
      </g>
      <g data-aira-socket>
        <rect x="13" y="8" width="5" height="8" rx="1.5" />
        <path d="M18 12h4" />
      </g>
      <circle data-aira-spark cx="12.5" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

function ActivityMark({ phase }: { readonly phase: Activity }) {
  if (phase === "stopped") return <EditorIcon name="x" size={12} />
  if (phase === "reconnecting") return <UnpluggedMark />
  return <AiraMark moving={thinking.has(phase)} />
}

function PhaseRoll({ text }: { readonly text: string }) {
  const [shown, setShown] = useState<{ readonly text: string; readonly previous?: string; readonly rolled?: true }>({
    text,
  })
  if (shown.text !== text) setShown({ text, previous: shown.text, rolled: true })
  return (
    <span className="aira-phase-roll relative flex min-h-6 items-center overflow-hidden">
      {shown.previous === undefined ? null : (
        <span
          key={`out-${shown.previous}-${text}`}
          aria-hidden="true"
          className="aira-phase-out absolute inset-y-0 left-0 flex items-center whitespace-nowrap"
          onAnimationEnd={() => setShown({ text, rolled: true })}
        >
          {shown.previous}
        </span>
      )}
      <span key={text} className={cn(shown.rolled ? "aira-phase-in" : "aira-phase-first", "flex min-h-6 items-center")}>
        {text}
      </span>
    </span>
  )
}

export function AiraActivity({ phase }: { readonly phase: Activity }) {
  return (
    <div className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-quiet" data-aira-activity={phase}>
      <span
        className={
          phase === "reconnecting"
            ? "relative flex size-6 shrink-0 items-center justify-center text-quiet"
            : "relative flex size-6 shrink-0 items-center justify-center text-primary"
        }
      >
        <ActivityMark phase={phase} />
      </span>
      <PhaseRoll text={airaActivityCopy[phase]} />
    </div>
  )
}
