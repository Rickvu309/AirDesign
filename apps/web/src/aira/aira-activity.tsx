import { EditorIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
import type { AiraEvent } from "@/aira/aira-loop"
import { stepLine } from "@/aira/aira-steps"
import "./aira-activity.css"

export const airaActivityCopy = {
  waiting: airaCopy.waiting,
  writing: airaCopy.writing,
  tool: airaCopy.runningStep,
  next: airaCopy.waitingForNext,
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

function CompassMark({ moving }: { readonly moving: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      className="shrink-0"
      aria-hidden="true"
      data-compass={moving ? "moving" : "still"}
    >
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4.5 20.5 9.4 10.2" />
        <path data-compass-leg d="M19.5 20.5 14.6 10.2" />
        <g data-compass-arc>
          <path d="M4.5 20.5Q12 23.5 19.5 20.5" strokeWidth="1.5" />
        </g>
      </g>
      <path
        fill="currentColor"
        d="M12 1.6c.43 2.37 1.63 3.57 4 4-2.37.43-3.57 1.63-4 4-.43-2.37-1.63-3.57-4-4 2.37-.43 3.57-1.63 4-4z"
      />
    </svg>
  )
}

function ActivityMark({ phase }: { readonly phase: Activity }) {
  if (phase === "stopped") return <EditorIcon name="x" size={12} />
  if (phase === "reconnecting")
    return (
      <span className="flex" data-aira-plug>
        <EditorIcon name="plug" size={14} />
      </span>
    )
  return <CompassMark moving={thinking.has(phase)} />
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
        <span className="aira-activity-phase flex min-h-6 items-center" key={phase}>
          {airaActivityCopy[phase]}
        </span>
      </div>
      {slow && phase !== "stopped" && phase !== "reconnecting" && (
        <p className="aira-activity-phase pl-8 text-xs leading-relaxed text-quiet" data-aira-slow>
          {airaCopy.slow}
        </p>
      )}
    </div>
  )
}
