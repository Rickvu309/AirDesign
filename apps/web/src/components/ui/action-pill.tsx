import { X } from "lucide-react"
import type { ReactNode } from "react"
import { StatusPill } from "@/components/ui/status-pill"
import { productCopy } from "@/copy/product-copy"
import { cn } from "@/lib/class-names"

const control =
  "flex h-7 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current motion-safe:transition-[background-color,color,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:enabled:active:scale-[0.96]"

export function ActionPill({
  text,
  action,
  onAct,
  onClose,
  error = false,
}: {
  text: ReactNode
  action?: string
  onAct?: (pointer: boolean) => void
  onClose?: (() => void) | undefined
  error?: boolean
}) {
  if (action === undefined) return <StatusPill layout="message">{text}</StatusPill>
  return (
    <StatusPill error={error} layout="action">
      <span className="min-w-0 flex-1 py-1 text-pretty">{text}</span>
      <button
        type="button"
        className={cn(
          control,
          "px-2.5 font-medium whitespace-nowrap",
          error ? "bg-line/60 hover:bg-line active:bg-black/12" : "bg-white/12 hover:bg-white/20 active:bg-white/25",
        )}
        onClick={(event) => onAct?.(event.detail > 0)}
      >
        {action}
      </button>
      {onClose === undefined ? null : (
        <button
          type="button"
          aria-label={productCopy.close}
          onClick={onClose}
          className={cn(
            control,
            "-ms-1.5 w-7",
            error
              ? "text-muted-foreground hover:bg-muted hover:text-foreground active:bg-line"
              : "text-white/70 hover:bg-white/10 hover:text-white active:bg-white/15",
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </StatusPill>
  )
}
