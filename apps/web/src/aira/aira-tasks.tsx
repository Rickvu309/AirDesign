import type { AiraStep } from "@/aira/aira-loop"
import { stepLine } from "@/aira/aira-steps"
import { EditorIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"

export function AiraTasks({ steps }: { readonly steps: readonly AiraStep[] }) {
  const tasks = steps.flatMap((step) => {
    if (step.kind !== "tool") return []
    const text = stepLine(step.name, step.state, step.summary)
    return text === null ? [] : [{ id: step.id, text, state: step.state }]
  })
  if (tasks.length === 0) return null
  const done = tasks.filter((task) => task.state === "done").length

  return (
    <details className="group/tasks mx-3 mb-1 shrink-0" data-aira-tasks>
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 rounded-[var(--shape-control)] px-2.5 text-xs outline-offset-2 hover:bg-line/50 [&::-webkit-details-marker]:hidden">
        <span className="font-medium">{airaCopy.tasks}</span>
        <span className="text-muted-foreground tabular-nums">{airaCopy.tasksDone(done, tasks.length)}</span>
        <span className="ml-auto shrink-0 text-muted-foreground group-open/tasks:rotate-180">
          <EditorIcon name="chevu" size={13} />
        </span>
      </summary>
      <ul
        aria-label={airaCopy.tasks}
        className="max-h-[min(12rem,25dvh)] overflow-y-auto overscroll-contain px-2.5 pt-0.5 pb-1 text-xs"
      >
        {tasks.map((task) => (
          <li key={task.id} className="flex min-h-7 items-start gap-2 py-1.5 leading-4">
            <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
              {task.state === "working" ? (
                <span aria-hidden="true" className="size-2 rounded-full border border-primary" />
              ) : (
                <EditorIcon
                  name={task.state === "done" ? "check" : task.state === "refused" ? "x" : "minus"}
                  size={13}
                />
              )}
            </span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{task.text}</span>
            <span className={task.state === "done" || task.state === "working" ? "sr-only" : "text-muted-foreground"}>
              {airaCopy.taskState[task.state]}
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}
