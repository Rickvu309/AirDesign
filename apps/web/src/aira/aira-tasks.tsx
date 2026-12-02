import type { ModelMessage } from "@airdesign/catalog"
import type { AiraStep, ToolState } from "@/aira/aira-loop"
import { stepLine } from "@/aira/aira-steps"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { airaCopy } from "@/copy/aira-copy"

export function AiraTasks({
  steps,
  history,
  activeTool,
}: {
  readonly steps: readonly AiraStep[]
  readonly history: readonly ModelMessage[]
  readonly activeTool: string | undefined
}) {
  const confirmed = new Set(
    history.flatMap((reply) =>
      reply.role === "assistant" ? reply.content.flatMap((block) => (block.type === "tool_use" ? [block.id] : [])) : [],
    ),
  )
  const tasks = steps.flatMap<{ id: string; text: string; state: ToolState | "queued" }>((step) => {
    if (step.kind !== "tool") return []
    if ((step.state === "working" || step.state === "stopped") && !confirmed.has(step.id)) return []
    const text = stepLine(step.name, step.state, step.summary)
    const state = step.state === "working" && step.id !== activeTool ? "queued" : step.state
    return text === null ? [] : [{ id: step.id, text, state }]
  })
  if (tasks.length === 0) return null
  const done = tasks.filter((task) => task.state === "done").length

  return (
    <details
      className="group/tasks relative mx-5 -mb-px shrink-0 rounded-t-[var(--shape-control)] border border-b-0 border-line bg-white"
      data-aira-tasks
    >
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-t-[var(--shape-control)] px-2 text-xs outline-offset-2 hover:bg-line/50 [&::-webkit-details-marker]:hidden">
        <span className="font-medium">{airaCopy.tasks}</span>
        <span aria-hidden="true" className="text-muted-foreground tabular-nums">
          ({done}/{tasks.length})
        </span>
        <span className="sr-only">{airaCopy.tasksDone(done, tasks.length)}</span>
        <span className="ml-auto shrink-0 text-muted-foreground group-open/tasks:rotate-180">
          <EditorIcon name="chevu" size={12} />
        </span>
      </summary>
      <ul
        aria-label={airaCopy.tasks}
        className="max-h-[min(10rem,25dvh)] overflow-y-auto overscroll-contain px-1 pb-1 text-xs"
      >
        {tasks.map((task) => (
          <li
            key={task.id}
            className={cn(
              "flex min-h-6.5 items-start gap-1.5 rounded-[var(--shape-control)] px-1 py-1 leading-4",
              task.state === "working" && "bg-line/50 font-medium",
            )}
          >
            <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
              {task.state === "working" ? (
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full border border-primary motion-safe:animate-spin motion-safe:border-r-transparent"
                />
              ) : task.state === "queued" ? (
                <span aria-hidden="true" className="size-2 rounded-full border border-current" />
              ) : (
                <EditorIcon
                  name={task.state === "done" ? "check" : task.state === "refused" ? "x" : "minus"}
                  size={13}
                />
              )}
            </span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{task.text}</span>
            <span
              className={
                task.state === "done" || task.state === "working" || task.state === "queued"
                  ? "sr-only"
                  : "text-muted-foreground"
              }
            >
              {task.state === "queued" ? airaCopy.taskQueued : airaCopy.taskState[task.state]}
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}
