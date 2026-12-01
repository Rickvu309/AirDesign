import { EditorIcon, SparkIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import type { AiraEvent, AiraStep } from "@/aira/aira-loop"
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

export function airaActivityAfter(
  previous: Activity | undefined,
  event: AiraEvent,
  steps: readonly AiraStep[],
): Activity | undefined {
  switch (event.type) {
    case "ask":
    case "retry":
    case "add":
      return "waiting"
    case "text":
      return previous === "tool" ? "tool" : "writing"
    case "tool":
      return stepLine(event.name, "working") === null ? previous : "tool"
    case "replied":
    case "answered": {
      const running = steps.some(
        (step) => step.kind === "tool" && step.state === "working" && stepLine(step.name, step.state) !== null,
      )
      if (running) return "tool"
      return event.type === "answered" ? "next" : previous
    }
    case "end":
      return event.end === "stopped" ? "stopped" : undefined
    default:
      return previous
  }
}

export function AiraActivity({ phase, slow }: { readonly phase: Activity; readonly slow: boolean }) {
  return (
    <div className="flex flex-col gap-1" data-aira-activity={phase}>
      <div className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-quiet">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-line text-primary">
          {phase === "stopped" ? <EditorIcon name="x" size={12} /> : <SparkIcon size={14} />}
        </span>
        <span className="font-medium text-foreground">{productCopy.agentName}</span>
        <span className="aira-activity-phase flex min-h-6 items-center gap-2" key={phase}>
          {airaActivityCopy[phase]}
          {phase === "waiting" || phase === "writing" || phase === "next" ? (
            <span className="aira-activity-dots flex items-center gap-0.5" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          ) : null}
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
