import { X } from "lucide-react"
import type { ReactNode } from "react"
import { EditorIcon } from "@/components/ui/editor-icons"
import { StatusPill } from "@/components/ui/status-pill"
import { productCopy } from "@/copy/product-copy"
import { cn } from "@/lib/class-names"

export type NoticeText = string | { title: string; detail: string; preview: ReactNode }

const control =
  "flex h-8.5 shrink-0 items-center justify-center rounded-[var(--shape-card)] motion-safe:transition-[background-color,color,scale,translate,box-shadow] motion-safe:duration-150 motion-safe:ease-out motion-safe:enabled:active:scale-[0.96]"

export function ActionPill({
  text,
  action,
  onAct,
  onClose,
  error = false,
}: {
  text: NoticeText
  action?: string
  onAct?: (pointer: boolean) => void
  onClose?: (() => void) | undefined
  error?: boolean
}) {
  if (action === undefined && typeof text === "string") return <StatusPill layout="message">{text}</StatusPill>
  return (
    <StatusPill error={error && typeof text === "string"} layout="action">
      {typeof text === "string" ? (
        <span className="min-w-0 flex-1 text-pretty">{text}</span>
      ) : (
        <div className="min-w-0 flex-1">
          <span className="block text-[length:var(--type-dense)] font-semibold tracking-dialog-title min-[420px]:text-[length:var(--type-body)]">
            {text.title}
          </span>
          <bdi
            title={text.detail}
            className="mt-0.5 line-clamp-2 max-[420px]:line-clamp-1 text-left text-[length:var(--type-caption)] leading-4 text-muted-foreground"
          >
            {text.detail}
          </bdi>
        </div>
      )}
      {action !== undefined && (
        <button
          type="button"
          className={cn(
            control,
            "gap-1.5 border border-field-edge bg-background px-2 font-medium max-[420px]:text-[length:var(--type-caption)] whitespace-nowrap shadow-[var(--shadow-notice-key)] hover:bg-muted active:shadow-none motion-safe:active:translate-y-0.5 min-[420px]:px-3",
          )}
          onClick={(event) => onAct?.(event.detail > 0)}
        >
          {typeof text !== "string" && (
            <EditorIcon name={error ? "restart" : "undo"} strokeWidth={2} className="max-[420px]:hidden" />
          )}
          {action}
        </button>
      )}
      {typeof text !== "string" && text.preview}
      {onClose !== undefined && (
        <button
          type="button"
          aria-label={productCopy.close}
          onClick={onClose}
          className={cn(
            control,
            "-ms-1.5 w-7 text-muted-foreground hover:bg-black/5 hover:text-foreground active:bg-black/10",
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </StatusPill>
  )
}
