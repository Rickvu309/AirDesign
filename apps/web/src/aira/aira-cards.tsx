import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"

export const cardClass =
  "flex flex-col gap-3 rounded-xl bg-white p-3.5 shadow-[0px_0px_0px_1px_var(--line),0px_1px_2px_var(--black-5)]"
export const cardTitle = "text-[length:var(--type-dense)] leading-ui-tight font-semibold text-foreground"

export function ContinueCard({
  words,
  progress,
  onResume,
  undo,
}: {
  words: { readonly title: string; readonly action: string }
  progress: string | undefined
  onResume: () => void
  undo: ReactNode
}) {
  return (
    <div className={cardClass} data-aira-resume>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <span className={cardTitle}>{words.title}</span>
        {progress === undefined ? null : <span className="text-xs tabular-nums text-muted-foreground">{progress}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="dense" onClick={onResume}>
          {words.action}
        </Button>
        {undo}
      </div>
    </div>
  )
}

export function FailedMark() {
  return (
    <span className="flex size-5 items-center justify-center rounded-[var(--shape-control)] bg-[linear-gradient(180deg,var(--danger-light),var(--destructive))] shadow-[inset_0px_1px_0px_var(--white-35),0px_0px_0px_1px_var(--danger-edge),0px_1px_2px_var(--black-12)]">
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <path d="M6 2.6v4.2" stroke="var(--background)" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="6" cy="9.2" r="1" fill="var(--background)" />
      </svg>
    </span>
  )
}

export function LimitMark() {
  return (
    <span className="flex size-5 items-center justify-center rounded-[var(--shape-control)] bg-[linear-gradient(180deg,var(--danger-light),var(--destructive))] shadow-[0_1px_0_0_rgb(255_255_255/35%),0_0_0_1px_var(--danger-edge),0_1px_2px_rgb(0_0_0/12%)]">
      <span className="size-[var(--space-8)] rounded-full shadow-[0_0_0_0.82px_var(--background),inset_0_0_0_0.82px_var(--background)]" />
    </span>
  )
}
