import type { ComponentProps, ReactNode } from "react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import "./aira-motion.css"

export type StepStatus = "queued" | "running" | "error" | "stopped"

const lineClass =
  "flex min-h-6 max-w-full min-w-0 items-center gap-1.5 text-[length:var(--type-dense)] text-muted-foreground"

function StepMark({ status }: { status: StepStatus | undefined }) {
  if (status === "queued") {
    return (
      <span data-step-mark="queued" className="grid size-3 shrink-0 place-items-center" aria-hidden="true">
        <span className="size-1 rounded-full bg-current" />
      </span>
    )
  }
  const running = status === "running"
  const settled = status === "error" || status === "stopped" ? "x" : "check"
  const fade = "col-start-1 row-start-1 motion-safe:[transition:opacity_var(--aira-exit)_var(--aira-ease-out)]"

  return (
    <span data-step-mark={running ? "progress" : settled} className="grid size-3 shrink-0" aria-hidden="true">
      <span className={cn(fade, "text-primary", running ? "motion-safe:animate-spin" : "opacity-0")}>
        <svg viewBox="0 0 12 12" width={12} height={12} fill="none">
          <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
          <path d="M10.5 6A4.5 4.5 0 0 0 6 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </span>
      <span className={cn(fade, "flex", running && "opacity-0")}>
        <EditorIcon name={settled} size={12} />
      </span>
    </span>
  )
}

export function ChainOfThoughtCount({ className, children, ...props }: ComponentProps<typeof CollapsibleTrigger>) {
  return (
    <CollapsibleTrigger
      data-step-count
      className={cn(
        "group/steps flex h-6 w-fit items-center gap-1.5 rounded-full border border-line pr-2 pl-1.5 text-xs text-muted-foreground tabular-nums outline-hidden [transition:color_var(--ease-micro),border-color_var(--ease-micro)] hover:border-muted-foreground hover:text-foreground",
        className,
      )}
      {...props}
    >
      <EditorIcon name="check" size={12} />
      <span className="flex items-center gap-1">{children}</span>
      <svg
        viewBox="0 0 10 10"
        width={10}
        height={10}
        className="shrink-0 motion-safe:[transition:transform_var(--aira-enter-small)_var(--aira-ease-out)] group-data-[panel-open]/steps:rotate-90"
        aria-hidden="true"
      >
        <path d="M3.5 2.5 7 5l-3.5 2.5z" fill="currentColor" />
      </svg>
    </CollapsibleTrigger>
  )
}

function StepTitle({ children }: { children: ReactNode }) {
  return <span className="min-w-0 truncate">{children}</span>
}

export function ChainOfThoughtLine({
  status,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { status?: StepStatus | undefined }) {
  return (
    <div data-status={status} className={cn(lineClass, className)} {...props}>
      <StepMark status={status} />
      <StepTitle>{children}</StepTitle>
    </div>
  )
}

export function ChainOfThought({ className, ...props }: ComponentProps<typeof Collapsible>) {
  return <Collapsible className={cn("flex w-full min-w-0 flex-col", className)} {...props} />
}

export function ChainOfThoughtContent({ className, children, ...props }: ComponentProps<typeof CollapsibleContent>) {
  return (
    <CollapsibleContent
      className="h-(--collapsible-panel-height) overflow-hidden [transition:height_var(--aira-enter-small)_var(--aira-ease-out)] data-[ending-style]:h-0 data-[ending-style]:[transition-duration:var(--aira-exit)] data-[starting-style]:h-0 motion-reduce:[transition:none]"
      {...props}
    >
      <ul className={cn("mt-1 ml-1 flex flex-col gap-0.5 border-l border-line pl-3", className)}>{children}</ul>
    </CollapsibleContent>
  )
}

export function ChainOfThoughtStep({
  status,
  className,
  children,
  ...props
}: ComponentProps<"li"> & { status?: StepStatus | undefined }) {
  return (
    <li data-status={status} className={cn(lineClass, className)} {...props}>
      <StepMark status={status} />
      <StepTitle>{children}</StepTitle>
    </li>
  )
}
