import type { AiraTodo } from "@airdesign/catalog"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { airaCopy } from "@/copy/aira-copy"

export function AiraTasks({ plan, working }: { readonly plan: AiraTodo; readonly working: boolean }) {
  const { tasks, completed } = plan
  const active = working && completed < tasks.length

  return (
    <details
      className="group/tasks shrink-0 border-b border-line"
      open
      data-aira-tasks
      data-active={active || undefined}
    >
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-t-[var(--shape-dialog)] pr-3 pl-3 text-xs outline-offset-2 hover:bg-line/50 [&::-webkit-details-marker]:hidden">
        <span className="font-medium">{airaCopy.tasks}</span>
        <span aria-hidden="true" className="text-muted-foreground tabular-nums">
          ({completed}/{tasks.length})
        </span>
        <span className="sr-only">{airaCopy.tasksDone(completed, tasks.length)}</span>
        <span className="ml-auto shrink-0 text-muted-foreground group-open/tasks:rotate-180">
          <EditorIcon name="chevu" size={12} />
        </span>
      </summary>
      <ul
        aria-label={airaCopy.tasks}
        className="max-h-[min(10rem,25dvh)] overflow-y-auto overscroll-contain px-2 pb-1 text-xs"
      >
        {tasks.map((task, index) => {
          const state = index < completed ? "done" : index > completed ? "queued" : working ? "working" : "stopped"
          return (
            <li
              key={`${String(index)}-${task}`}
              aria-current={state === "working" ? "step" : undefined}
              className={cn(
                "flex min-h-6.5 items-start gap-1.5 rounded-[var(--shape-control)] px-1 py-1 leading-4",
                state === "working" && "bg-line/50 font-medium",
              )}
            >
              <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
                {state === "working" ? (
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full border border-primary motion-safe:animate-spin motion-safe:border-r-transparent"
                  />
                ) : state === "queued" ? (
                  <span aria-hidden="true" className="size-2 rounded-full border border-current" />
                ) : (
                  <EditorIcon name={state === "done" ? "check" : "minus"} size={13} />
                )}
              </span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{task}</span>
              <span className={state === "stopped" ? "text-muted-foreground" : "sr-only"}>
                {state === "queued" ? airaCopy.taskQueued : airaCopy.taskState[state]}
              </span>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
