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
    <details
      className="group/tasks mx-3 mb-2 shrink-0 rounded-[var(--shape-dialog)] border border-line bg-white"
      data-aira-tasks
    >
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-[var(--shape-dialog)] px-3 text-xs outline-offset-2 hover:bg-line/50 [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 text-muted-foreground">
          <EditorIcon name="bullets" size={15} />
        </span>
        <span className="min-w-0 flex-1 font-medium">{airaCopy.tasks}</span>
        <span className="text-muted-foreground tabular-nums">{airaCopy.tasksDone(done, tasks.length)}</span>
        <span className="shrink-0 text-muted-foreground group-open/tasks:rotate-180">
          <EditorIcon name="chevu" size={13} />
        </span>
      </summary>
      <ul
        aria-label={airaCopy.tasks}
        className="max-h-[min(12rem,25dvh)] space-y-1 overflow-y-auto border-t border-line px-3 py-2 text-xs"
      >
        {tasks.map((task) => (
          <li key={task.id} className="flex items-start justify-between gap-2">
            <span className="min-w-0 [overflow-wrap:anywhere]">{task.text}</span>
            <span className="shrink-0 text-muted-foreground">{airaCopy.taskState[task.state]}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}
