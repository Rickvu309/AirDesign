import { EditorIcon, SparkIcon } from "@/components/ui/editor-icons"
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
}

export type Activity = keyof typeof airaActivityCopy

export type ReplyActivity =
  | { readonly phase: Exclude<Activity, "tool">; readonly tool?: never }
  | { readonly phase: "tool"; readonly tool: string }

type ActivityEvent = AiraEvent | { readonly type: "running"; readonly id: string; readonly name: string }

export function airaActivityAfter(
  previous: ReplyActivity | undefined,
  event: ActivityEvent,
): ReplyActivity | undefined {
  switch (event.type) {
    case "ask":
    case "retry":
    case "add":
      return { phase: "waiting" }
    case "text":
      return previous?.phase === "tool" || previous?.phase === "writing" ? previous : { phase: "writing" }
    case "running":
      return stepLine(event.name, "working") === null ? previous : { phase: "tool", tool: event.id }
    case "answered":
      return { phase: "next" }
    case "end":
      return event.end === "stopped" ? { phase: "stopped" } : undefined
    default:
      return previous
  }
}

export function AiraActivity({ phase, slow }: { readonly phase: Activity; readonly slow: boolean }) {
  return (
    <div className="flex flex-col gap-1" data-aira-activity={phase}>
      <div className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-quiet">
        <span className="aira-activity-icon relative flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          {phase === "stopped" ? <EditorIcon name="x" size={12} /> : <SparkIcon size={14} />}
        </span>
        <span className="aira-activity-phase flex min-h-6 items-center" key={phase}>
          {airaActivityCopy[phase]}
        </span>
      </div>
      {slow && phase !== "stopped" && (
        <p className="aira-activity-phase pl-8 text-xs leading-relaxed text-quiet" data-aira-slow>
          {airaCopy.slow}
        </p>
      )}
    </div>
  )
}
