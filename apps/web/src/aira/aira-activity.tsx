import { useState } from "react"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Tiles } from "@/components/ui/tiles"
import { airaCopy } from "@/copy/aira-copy"
import { cn } from "@/lib/class-names"
import type { AiraEvent, AiraExchange } from "@/aira/aira-loop"
import { tellsStep } from "@/aira/aira-steps"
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
  | {
      readonly phase: "tool"
      readonly tool: string
      readonly starting?: Pick<Extract<AiraEvent, { type: "tool-start" }>, "name" | "said" | "summary">
    }

type ActivityEvent = AiraEvent | { readonly type: "running"; readonly id: string; readonly name: string }

type Starting = NonNullable<Extract<ReplyActivity, { phase: "tool" }>["starting"]>

const withoutSaid = ({ said: _, ...starting }: Starting): Starting => starting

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
      if (event.fresh === true && previous?.phase === "tool" && previous.starting !== undefined)
        return { ...previous, starting: withoutSaid(previous.starting) }
      return previous?.phase === "tool" || previous?.phase === "writing" ? previous : { phase: "writing" }
    case "tool-start": {
      const { id, name, said, summary } = event
      const other = previous?.phase === "tool" && previous.starting !== undefined
      if ((other && (previous.tool !== id || summary === undefined)) || !tellsStep(name)) return previous
      const words = { ...(said === undefined ? {} : { said }), ...(summary === undefined ? {} : { summary }) }
      return { phase: "tool", tool: id, starting: { name, ...words } }
    }
    case "running":
      if (previous?.phase === "tool" && previous.starting !== undefined && previous.tool !== event.id) return previous
      return tellsStep(event.name) ? { phase: "tool", tool: event.id } : previous
    case "replied": {
      const first = event.content.find((block) => block.type === "tool_use")
      return previous?.phase === "tool" && previous.tool === first?.id ? previous : { phase: "next" }
    }
    case "answered":
      return { phase: "next" }
    case "landed":
      return previous?.phase === "tool" && previous.tool === event.id ? { phase: "next" } : previous
    case "end":
      return event.end === "stopped" ? { phase: "stopped" } : undefined
    default:
      return previous
  }
}

export function withStarting(exchange: AiraExchange, activity: ReplyActivity | undefined): AiraExchange {
  if (activity?.phase !== "tool" || activity.starting === undefined || exchange.end !== "working") return exchange
  const { tool: id, starting } = activity
  if (exchange.steps.some((step) => step.kind === "tool" && step.id === id)) return exchange
  const said = starting.said === undefined ? [] : [{ kind: "text", text: starting.said } as const]
  return {
    ...exchange,
    steps: [
      ...exchange.steps,
      ...said,
      {
        kind: "tool",
        id,
        name: starting.name,
        state: "working",
        ...(starting.summary === undefined ? {} : { summary: starting.summary }),
      },
    ],
  }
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
    <div className="flex min-h-6 flex-wrap items-center gap-x-1.5 text-xs text-quiet" data-aira-activity={phase}>
      {phase === "stopped" ? (
        <span className="flex size-6 shrink-0 items-center justify-center text-primary">
          <EditorIcon name="x" size={12} />
        </span>
      ) : (
        <Tiles size={15} />
      )}
      <PhaseRoll text={airaActivityCopy[phase]} />
    </div>
  )
}
