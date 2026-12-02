import type { Run } from "@airdesign/catalog"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { airaCopy } from "@/copy/aira-copy"

const mark = { planned: null, checking: "search", done: "check", left: "minus" } as const

export function AiraPlanDock({ run, onNotify }: { readonly run: Run; readonly onNotify?: (() => void) | undefined }) {
  const done = run.rows.filter((row) => row.state === "done").length

  return (
    <details className="group/plan shrink-0 border-b border-line" open data-aira-plan>
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-t-[var(--shape-dialog)] px-3 text-xs outline-offset-2 hover:bg-line/50 [&::-webkit-details-marker]:hidden">
        <span className="font-medium">{airaCopy.plan}</span>
        <span aria-hidden="true" className="text-muted-foreground tabular-nums">
          ({done}/{run.rows.length})
        </span>
        <span className="sr-only">{airaCopy.rowsDone(done, run.rows.length)}</span>
        <span className="ml-auto shrink-0 text-muted-foreground group-open/plan:rotate-180">
          <EditorIcon name="chevu" size={12} />
        </span>
      </summary>
      <ul
        aria-label={airaCopy.plan}
        className="max-h-[min(10rem,25dvh)] overflow-y-auto overscroll-contain px-2 pb-1 text-xs"
      >
        {run.rows.map(({ key, title, state, reason }) => {
          const icon = mark[state]
          return (
            <li
              key={key}
              data-plan-state={state}
              className={cn(
                "flex min-h-6.5 items-start gap-1.5 rounded-[var(--shape-control)] px-1 py-1 leading-4",
                state === "checking" && "bg-line/50",
              )}
            >
              <span
                aria-hidden="true"
                className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
              >
                {icon === null ? (
                  <span className="size-2 rounded-full border border-current" />
                ) : (
                  <EditorIcon name={icon} size={13} />
                )}
              </span>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span>{title}</span>
                {state === "left" && reason !== undefined && (
                  <p className="text-muted-foreground">{airaCopy.rowLeftReason(reason)}</p>
                )}
              </div>
              <span className="shrink-0 text-muted-foreground">{airaCopy.rowState[state]}</span>
            </li>
          )
        })}
      </ul>
      {onNotify === undefined ? null : (
        <div className="border-t border-line px-2 py-1">
          <Button type="button" variant="ghost" size="xs" onClick={onNotify}>
            {airaCopy.notifyWhenDone}
          </Button>
        </div>
      )}
    </details>
  )
}
