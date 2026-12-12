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
        error ? "bg-background text-foreground" : "bg-foreground text-white",
        layout === "action" ? "gap-2.5 py-1.5 ps-3 pe-1.5" : "px-3.5 py-2",
      )}
    >
      {error ? <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-danger-text" /> : null}
      {children}
    </div>
  )
}
