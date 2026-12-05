import { useState } from "react"
import { EditorIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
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

function HaloMark({ moving }: { readonly moving: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      className="shrink-0"
      aria-hidden="true"
      data-aira-mark="halo"
      data-moving={moving ? "" : undefined}
    >
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 12 7.5 19.5" />
        <path data-aira-halo-leg d="M12 12 16.5 19.5" />
      </g>
      <path fill="currentColor" transform="translate(12 12) scale(0.7) translate(-12 -5.6)" d={star} />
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
  return <HaloMark moving={thinking.has(phase)} />
}

function PhaseRoll({ text }: { readonly text: string }) {
  const [shown, setShown] = useState<{ readonly text: string; readonly previous?: string }>({ text })
  if (shown.text !== text) setShown({ text, previous: shown.text })
  return (
    <span className="aira-phase-roll relative flex min-h-6 items-center overflow-hidden">
      {shown.previous === undefined ? null : (
        <span
          key={`out-${shown.previous}-${text}`}
          aria-hidden="true"
          className="aira-phase-out absolute inset-y-0 left-0 flex items-center whitespace-nowrap"
          onAnimationEnd={() => setShown({ text })}
        >
          {shown.previous}
        </span>
      )}
      <span key={text} className="aira-phase-in flex min-h-6 items-center">
        {text}
      </span>
    </span>
  )
}

export function AiraActivity({ phase, slow }: { readonly phase: Activity; readonly slow: boolean }) {
  return (
    <div className="flex flex-col gap-1" data-aira-activity={phase}>
      <div className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-quiet">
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
      {slow && phase !== "stopped" && phase !== "reconnecting" && (
        <p className="aira-activity-note pl-8 text-xs leading-relaxed text-quiet" data-aira-slow>
          {airaCopy.slow}
        </p>
      )}
    </div>
  )
}
