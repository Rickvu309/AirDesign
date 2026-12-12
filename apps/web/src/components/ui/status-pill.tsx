import { CircleAlert } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/class-names"

export function StatusPill({
  children,
  error = false,
  layout,
}: {
  error?: boolean
  children: ReactNode
  layout: "action" | "message"
}) {
  return (
    <div
      className={cn(
        "pointer-events-auto flex h-auto min-h-10 w-max max-w-full items-center rounded-[var(--shape-dialog)] border border-transparent text-[length:var(--type-dense)] leading-ui-tight shadow-[var(--shadow-notice)] [overflow-wrap:anywhere]",
        layout === "action"
          ? "gap-2 bg-background bg-linear-to-b from-background to-muted/80 py-2 ps-2.5 pe-1.5 font-sans text-foreground min-[420px]:gap-3 min-[420px]:ps-3.5 min-[420px]:pe-2"
          : "bg-foreground px-3.5 py-2 text-white",
      )}
    >
      {error ? <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-danger-text" /> : null}
      {children}
    </div>
  )
}
